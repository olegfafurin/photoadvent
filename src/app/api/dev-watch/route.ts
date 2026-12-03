import { watch } from "node:fs";
import path from "node:path";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (process.env.NODE_ENV !== "development") {
    return new Response(null, { status: 204 });
  }

  const encoder = new TextEncoder();
  const dataDir = path.join(process.cwd(), "data");

  const stream = new ReadableStream({
    start(controller) {
      let closed = false;
      let debounceTimer: ReturnType<typeof setTimeout> | null = null;

      const safeEnqueue = (chunk: string) => {
        if (!closed) {
          try {
            controller.enqueue(encoder.encode(chunk));
          } catch {
            closed = true;
          }
        }
      };

      // Watch directory so atomic editor saves (write + rename) continue firing
      const watcher = watch(dataDir, (_eventType, filename) => {
        if (filename && filename !== "advent.json") return;
        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          safeEnqueue(`data: reload\n\n`);
        }, 80);
      });

      const keepAlive = setInterval(() => {
        safeEnqueue(`: keepalive\n\n`);
      }, 15000);

      request.signal.addEventListener("abort", () => {
        closed = true;
        if (debounceTimer) clearTimeout(debounceTimer);
        clearInterval(keepAlive);
        watcher.close();
        try {
          controller.close();
        } catch {
          // Already closed
        }
      });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
