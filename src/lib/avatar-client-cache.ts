export type AvatarClientStatus = "loading" | "ready" | "fallback";

export interface AvatarClientState {
  status: AvatarClientStatus;
  objectUrl: string | null;
}

export type AvatarListener = (state: AvatarClientState) => void;

export interface AvatarClientCacheOptions {
  fetchFn?: typeof fetch;
  createObjectUrl?: (blob: Blob) => string;
  revokeObjectUrl?: (url: string) => void;
  retryDelaysMs?: readonly number[];
  maxAttempts?: number;
  jitterFn?: () => number;
  sleepFn?: (ms: number, signal: AbortSignal) => Promise<void>;
}

// 1 initial attempt + 4 background retries = 5 requests max per username.
export const DEFAULT_MAX_AVATAR_ATTEMPTS = 5;
export const DEFAULT_RETRY_DELAYS_MS: readonly number[] = [2000, 5000, 12000, 25000];
export const INITIAL_AVATAR_STATE: AvatarClientState = {
  status: "loading",
  objectUrl: null,
};
const FALLBACK_AVATAR_STATE: AvatarClientState = {
  status: "fallback",
  objectUrl: null,
};

/**
 * Detects whether a `/api/avatar/[username]` response is the generated initials SVG fallback
 * rather than a real profile photo.
 */
export function isFallbackAvatarResponse(
  response: Pick<Response, "headers">
): boolean {
  const source = response.headers.get("x-avatar-source")?.trim().toLowerCase();
  if (source === "fallback") {
    return true;
  }
  const contentType = response.headers.get("content-type")?.trim().toLowerCase() ?? "";
  return contentType.includes("image/svg+xml");
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

function createAbortError(): Error {
  const err = new Error("Aborted");
  err.name = "AbortError";
  return err;
}

function parseRetryAfterMs(response: Pick<Response, "headers">): number | null {
  const raw = response.headers.get("retry-after")?.trim();
  if (!raw) return null;
  const seconds = Number(raw);
  if (Number.isFinite(seconds) && seconds > 0) {
    return Math.min(seconds * 1000, 60_000);
  }
  return null;
}

function defaultSleep(ms: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) {
    return Promise.reject(createAbortError());
  }

  return new Promise((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", onAbort);
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVisibilityChange);
      }
    };

    const finishWhenVisible = () => {
      if (
        typeof document !== "undefined" &&
        document.visibilityState === "hidden"
      ) {
        document.addEventListener("visibilitychange", onVisibilityChange);
        return;
      }
      cleanup();
      resolve();
    };

    const onVisibilityChange = () => {
      if (
        typeof document === "undefined" ||
        document.visibilityState !== "hidden"
      ) {
        cleanup();
        resolve();
      }
    };

    const onAbort = () => {
      cleanup();
      reject(createAbortError());
    };

    const timer = setTimeout(finishWhenVisible, ms);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

export function createAvatarClientCache(options: AvatarClientCacheOptions = {}) {
  const fetchFn =
    options.fetchFn ??
    ((input: RequestInfo | URL, init?: RequestInit) => globalThis.fetch(input, init));
  const createObjectUrl =
    options.createObjectUrl ?? ((blob: Blob) => URL.createObjectURL(blob));
  const revokeObjectUrl =
    options.revokeObjectUrl ?? ((url: string) => URL.revokeObjectURL(url));
  const retryDelaysMs = options.retryDelaysMs ?? DEFAULT_RETRY_DELAYS_MS;
  const maxAttempts =
    options.maxAttempts ??
    Math.min(DEFAULT_MAX_AVATAR_ATTEMPTS, 1 + retryDelaysMs.length);
  const jitterFn = options.jitterFn ?? (() => Math.floor(Math.random() * 500));
  const sleepFn = options.sleepFn ?? defaultSleep;

  const resolvedUrls = new Map<string, string>();
  const currentStates = new Map<string, AvatarClientState>();
  const attemptsUsed = new Map<string, number>();
  const exhaustedUsernames = new Set<string>();
  const subscribers = new Map<string, Set<AvatarListener>>();
  const activeControllers = new Map<string, AbortController>();

  function emit(username: string, nextState: AvatarClientState) {
    const prev = currentStates.get(username);
    if (
      prev &&
      prev.status === nextState.status &&
      prev.objectUrl === nextState.objectUrl
    ) {
      return;
    }

    currentStates.set(username, nextState);
    const listeners = subscribers.get(username);
    if (!listeners) return;
    for (const listener of listeners) {
      listener(nextState);
    }
  }

  function markExhausted(username: string) {
    exhaustedUsernames.add(username);
    emit(username, FALLBACK_AVATAR_STATE);
  }

  async function runFetchLoop(username: string, controller: AbortController) {
    const url = `/api/avatar/${encodeURIComponent(username)}`;

    try {
      while (!controller.signal.aborted) {
        const currentAttempt = attemptsUsed.get(username) ?? 0;
        if (currentAttempt >= maxAttempts || exhaustedUsernames.has(username)) {
          markExhausted(username);
          return;
        }

        attemptsUsed.set(username, currentAttempt + 1);
        let shouldRetry = false;
        let retryAfterMs: number | null = null;

        try {
          // Attempt 0 uses browser HTTP cache; retries revalidate while still populating browser cache on success.
          const response = await fetchFn(url, {
            cache: currentAttempt === 0 ? "default" : "reload",
            signal: controller.signal,
          });

          if (controller.signal.aborted) return;

          if (response.status >= 400 && response.status < 500 && response.status !== 429) {
            markExhausted(username);
            return;
          }

          if (!response.ok) {
            shouldRetry = true;
            retryAfterMs = parseRetryAfterMs(response);
          } else if (isFallbackAvatarResponse(response)) {
            emit(username, FALLBACK_AVATAR_STATE);
            shouldRetry = true;
          } else {
            const contentType =
              response.headers.get("content-type")?.trim().toLowerCase() ?? "";
            if (!contentType.startsWith("image/")) {
              shouldRetry = true;
            } else {
              const blob = await response.blob();
              if (controller.signal.aborted) return;

              if (blob.size > 0) {
                const objectUrl = createObjectUrl(blob);
                const previousUrl = resolvedUrls.get(username);
                if (previousUrl && previousUrl !== objectUrl) {
                  revokeObjectUrl(previousUrl);
                }
                resolvedUrls.set(username, objectUrl);
                emit(username, { status: "ready", objectUrl });
                return;
              }
              shouldRetry = true;
            }
          }
        } catch (error) {
          if (isAbortError(error) || controller.signal.aborted) {
            return;
          }
          shouldRetry = true;
        }

        const totalAttempts = attemptsUsed.get(username) ?? currentAttempt + 1;
        if (!shouldRetry || totalAttempts >= maxAttempts) {
          markExhausted(username);
          return;
        }

        const baseDelay =
          retryDelaysMs[Math.min(currentAttempt, retryDelaysMs.length - 1)] ?? 25000;
        const delayMs =
          Math.max(baseDelay, retryAfterMs ?? 0) + Math.max(0, jitterFn());

        try {
          await sleepFn(delayMs, controller.signal);
        } catch (error) {
          if (isAbortError(error) || controller.signal.aborted) {
            return;
          }
        }
      }
    } finally {
      if (activeControllers.get(username) === controller) {
        activeControllers.delete(username);
      }
    }
  }

  function startIfNeeded(username: string) {
    if (
      resolvedUrls.has(username) ||
      exhaustedUsernames.has(username) ||
      activeControllers.has(username) ||
      (attemptsUsed.get(username) ?? 0) >= maxAttempts
    ) {
      return;
    }
    const controller = new AbortController();
    activeControllers.set(username, controller);
    void runFetchLoop(username, controller);
  }

  function getSnapshot(username: string): AvatarClientState {
    if (!username) return FALLBACK_AVATAR_STATE;
    return currentStates.get(username) ?? INITIAL_AVATAR_STATE;
  }

  function subscribe(
    username: string,
    listener: AvatarListener,
    options: { emitCurrent?: boolean } = {}
  ): () => void {
    const cachedUrl = resolvedUrls.get(username);
    if (cachedUrl) {
      if (options.emitCurrent) {
        listener(getSnapshot(username));
      }
      return () => {};
    }

    if (exhaustedUsernames.has(username)) {
      if (options.emitCurrent) {
        listener(FALLBACK_AVATAR_STATE);
      }
      return () => {};
    }

    let listeners = subscribers.get(username);
    if (!listeners) {
      listeners = new Set();
      subscribers.set(username, listeners);
    }
    listeners.add(listener);

    if (options.emitCurrent) {
      listener(getSnapshot(username));
    }

    startIfNeeded(username);

    return () => {
      const set = subscribers.get(username);
      if (!set) return;
      set.delete(listener);
      if (set.size === 0) {
        subscribers.delete(username);
        // Defer abort to a microtask so React Strict Mode's immediate remount doesn't abort and waste an attempt.
        queueMicrotask(() => {
          const currentSet = subscribers.get(username);
          if (currentSet && currentSet.size > 0) return;
          const controller = activeControllers.get(username);
          if (controller) {
            controller.abort();
            activeControllers.delete(username);
          }
        });
      }
    };
  }

  return {
    getCachedUrl(username: string): string | null {
      return resolvedUrls.get(username) ?? null;
    },

    getSnapshot,

    subscribe(username: string, listener: AvatarListener): () => void {
      return subscribe(username, listener, { emitCurrent: true });
    },

    subscribeStore(username: string, onStoreChange: () => void): () => void {
      return subscribe(username, onStoreChange, { emitCurrent: false });
    },

    invalidate(username: string, badObjectUrl?: string) {
      const existing = resolvedUrls.get(username);
      if (existing && (!badObjectUrl || existing === badObjectUrl)) {
        resolvedUrls.delete(username);
        revokeObjectUrl(existing);
      }
      markExhausted(username);
    },
  };
}

export const avatarClientCache = createAvatarClientCache();
