"use client";

import { useState } from "react";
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

export function InstagramAvatar({
  handle,
  size = "sm",
  className = "",
}: InstagramAvatarProps) {
  const normalized = normalizeUsername(handle);
  const [failed, setFailed] = useState(false);
  const sizeClass = SIZE_CLASSES[size];

  if (failed || !normalized) {
    return (
      <span
        aria-hidden="true"
        className={`inline-flex shrink-0 items-center justify-center rounded-full bg-rose-100 font-bold text-rose-700 ring-2 ring-white ${sizeClass} ${className}`}
      >
        {getInitials(normalized || "ig")}
      </span>
    );
  }

  return (
    <img
      src={`/api/avatar/${encodeURIComponent(normalized)}`}
      alt={`@${normalized}`}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className={`inline-block shrink-0 rounded-full bg-slate-100 object-cover ring-2 ring-white ${sizeClass} ${className}`}
    />
  );
}
