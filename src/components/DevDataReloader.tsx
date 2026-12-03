"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export function DevDataReloader() {
  const router = useRouter();

  useEffect(() => {
    const source = new EventSource("/api/dev-watch");
    source.onmessage = () => {
      router.refresh();
    };
    return () => {
      source.close();
    };
  }, [router]);

  return null;
}
