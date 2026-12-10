"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  avatarClientCache,
  INITIAL_AVATAR_STATE,
} from "@/lib/avatar-client-cache";
import { getInitials, normalizeUsername } from "@/lib/username";

interface InstagramAvatarProps {
  handle: string;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<InstagramAvatarProps["size"]>, string> = {
  xs: "h-5 w-5 text-[9px]",
  sm: "h-6 w-6 text-[10px]",
  md: "h-8 w-8 text-xs",
  lg: "h-10 w-10 text-sm",
};

const NOOP_UNSUBSCRIBE = () => {};
const getServerSnapshot = () => INITIAL_AVATAR_STATE;

function InstagramAvatarInner({
  normalized,
  size,
  className,
}: {
  normalized: string;
  size: NonNullable<InstagramAvatarProps["size"]>;
  className: string;
}) {
  const sizeClass = SIZE_CLASSES[size];
  const placeholderRef = useRef<HTMLSpanElement | null>(null);
  const [inView, setInView] = useState(() =>
    Boolean(avatarClientCache.getCachedUrl(normalized))
  );

  useEffect(() => {
    if (inView) return;

    if (typeof IntersectionObserver === "undefined") {
      const id = setTimeout(() => setInView(true), 0);
      return () => clearTimeout(id);
    }

    const element = placeholderRef.current;
    if (!element) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: "120px" }
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, [inView]);

  const subscribe = useCallback(
    (onStoreChange: () => void) =>
      inView
        ? avatarClientCache.subscribeStore(normalized, onStoreChange)
        : NOOP_UNSUBSCRIBE,
    [inView, normalized]
  );

  const getSnapshot = useCallback(
    () => avatarClientCache.getSnapshot(normalized),
    [normalized]
  );

  const avatarState = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot
  );

  if (avatarState.status !== "ready" || !avatarState.objectUrl) {
    return (
      <span
        ref={placeholderRef}
        aria-hidden="true"
        className={`inline-flex shrink-0 items-center justify-center rounded-full bg-rose-100 font-bold text-rose-700 ring-2 ring-white ${sizeClass} ${className}`}
      >
        {getInitials(normalized)}
      </span>
    );
  }

  return (
    <img
      src={avatarState.objectUrl}
      alt={`@${normalized}`}
      decoding="async"
      onError={() => {
        avatarClientCache.invalidate(normalized, avatarState.objectUrl ?? undefined);
      }}
      className={`inline-block shrink-0 rounded-full bg-slate-100 object-cover ring-2 ring-white ${sizeClass} ${className}`}
    />
  );
}

export function InstagramAvatar({
  handle,
  size = "sm",
  className = "",
}: InstagramAvatarProps) {
  const normalized = normalizeUsername(handle);

  if (!normalized) {
    return (
      <span
        aria-hidden="true"
        className={`inline-flex shrink-0 items-center justify-center rounded-full bg-rose-100 font-bold text-rose-700 ring-2 ring-white ${SIZE_CLASSES[size]} ${className}`}
      >
        {getInitials("ig")}
      </span>
    );
  }

  return (
    <InstagramAvatarInner
      key={normalized}
      normalized={normalized}
      size={size}
      className={className}
    />
  );
}
