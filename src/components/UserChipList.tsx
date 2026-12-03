"use client";

import { useState, type MouseEvent } from "react";
import { normalizeUsername } from "@/lib/username";
import { InstagramAvatar } from "./InstagramAvatar";

const COMPACT_SHOW_COUNT = 2;
const COMPACT_AVATARS_LIMIT = 4;

function isInteractiveTarget(target: EventTarget | null): boolean {
  return target instanceof Element && Boolean(target.closest("a, button"));
}

export function UserChip({
  handle,
  displayName,
  pillClass = "border-white/70 bg-white/75 hover:bg-white/95 text-slate-900",
}: {
  handle: string;
  displayName?: string;
  pillClass?: string;
}) {
  const normalized = normalizeUsername(handle);
  if (!normalized) return null;

  return (
    <a
      href={`https://www.instagram.com/${encodeURIComponent(normalized)}/`}
      target="_blank"
      rel="noopener noreferrer"
      title={displayName ? `${displayName} (@${normalized})` : `@${normalized}`}
      className={`inline-flex min-h-[36px] items-center gap-2 rounded-full border py-1 pl-1.5 pr-3 text-sm font-medium transition-colors ${pillClass}`}
    >
      <InstagramAvatar handle={normalized} size="sm" />
      <span className="max-w-[170px] truncate">@{normalized}</span>
    </a>
  );
}

/**
 * Displays up to 2 user chips + a `+{remaining}` button when 3+ users share a group,
 * or all chips immediately when fewer than 3.
 * Tapping empty space inside the expanded container compacts the list back.
 */
export function ExpandableChipGroup({
  users,
  pillClass,
  expandButtonClass = "border-slate-300/80 bg-white/80 hover:bg-white text-slate-800",
}: {
  users: Array<{ handle: string; displayName?: string }>;
  pillClass?: string;
  expandButtonClass?: string;
}) {
  const [expanded, setExpanded] = useState(false);

  if (users.length === 0) return null;

  const isExpandable = users.length >= 3;
  const showAll = expanded || !isExpandable;
  const visible = showAll ? users : users.slice(0, COMPACT_SHOW_COUNT);
  const remaining = users.length - COMPACT_SHOW_COUNT;
  const canCollapseOnEmptyTap = isExpandable && expanded;

  const handleContainerClick = (event: MouseEvent<HTMLDivElement>) => {
    if (!canCollapseOnEmptyTap || isInteractiveTarget(event.target)) return;
    setExpanded(false);
  };

  return (
    <div
      onClick={handleContainerClick}
      className={`flex w-full flex-wrap items-center gap-2 ${
        canCollapseOnEmptyTap ? "cursor-pointer rounded-xl p-1 -m-1" : ""
      }`}
    >
      {visible.map((user) => (
        <UserChip
          key={normalizeUsername(user.handle)}
          handle={user.handle}
          displayName={user.displayName}
          pillClass={pillClass}
        />
      ))}
      {!showAll && remaining > 0 && (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          aria-label={`Show ${remaining} more players`}
          className={`inline-flex min-h-[36px] items-center justify-center rounded-full border px-3 text-sm font-bold transition-colors ${expandButtonClass}`}
        >
          +{remaining}
        </button>
      )}
    </div>
  );
}

/**
 * Displays previous-day puzzle solvers:
 * - Fewer than 3 solvers: shows full @username chips directly.
 * - 3 or more solvers: shows a compact preview footer with a clickable `+{remaining}` button;
 *   clicking `+{remaining}` replaces the footer completely with the full list of @username chips.
 *   Tapping empty space inside the expanded container compacts it back to the preview footer.
 */
export function ExpandableSolvers({ winners }: { winners: string[] }) {
  const [expanded, setExpanded] = useState(false);

  if (winners.length === 0) return null;

  const isExpandable = winners.length >= 3;
  const canCollapseOnEmptyTap = isExpandable && expanded;

  const handleContainerClick = (event: MouseEvent<HTMLDivElement>) => {
    if (!canCollapseOnEmptyTap || isInteractiveTarget(event.target)) return;
    setExpanded(false);
  };

  if (expanded || !isExpandable) {
    return (
      <div
        onClick={handleContainerClick}
        className={`flex w-full flex-wrap gap-1.5 ${
          canCollapseOnEmptyTap ? "cursor-pointer rounded-xl p-1 -m-1" : ""
        }`}
      >
        {winners.map((raw) => {
          const handle = normalizeUsername(raw);
          if (!handle) return null;
          return (
            <UserChip
              key={handle}
              handle={handle}
              pillClass="border-white/75 bg-white/75 hover:bg-white/95 text-slate-800"
            />
          );
        })}
      </div>
    );
  }

  const previewHandles = winners
    .slice(0, COMPACT_SHOW_COUNT)
    .map((h) => `@${normalizeUsername(h)}`);
  const remainingCount = winners.length - COMPACT_SHOW_COUNT;

  return (
    <div className="flex min-h-[40px] items-center justify-between gap-2 rounded-xl border border-white/60 bg-white/45 px-2.5 py-1.5">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <div className="flex shrink-0 -space-x-1.5">
          {winners.slice(0, COMPACT_AVATARS_LIMIT).map((raw) => {
            const handle = normalizeUsername(raw);
            return <InstagramAvatar key={handle} handle={handle} size="xs" />;
          })}
        </div>
        <p className="truncate text-xs text-slate-700 sm:text-sm">
          {previewHandles.join(", ")}
        </p>
      </div>

      <button
        type="button"
        onClick={() => setExpanded(true)}
        aria-label={`Show ${remainingCount} more solvers`}
        className="inline-flex min-h-[30px] shrink-0 items-center justify-center rounded-full border border-gray-100/90 bg-white/90 px-2.5 text-xs font-bold text-blue-950 shadow-2xs transition-colors hover:bg-blue-50"
      >
        +{remainingCount}
      </button>
    </div>
  );
}

/**
 * Displays current-day solvers:
 * - If no solvers: renders nothing (whole block absent).
 * - Compact tile: "Solved by", stacked profile icons, NO handles, and +N button.
 * - Expanded: full list of @username chips; tapping empty space compacts back to the tile.
 */
export function CurrentDaySolvers({ winners }: { winners: string[] }) {
  const [expanded, setExpanded] = useState(false);

  if (winners.length === 0) return null;

  const handleContainerClick = (event: MouseEvent<HTMLDivElement>) => {
    if (!expanded || isInteractiveTarget(event.target)) return;
    setExpanded(false);
  };

  if (expanded) {
    return (
      <div
        onClick={handleContainerClick}
        className="flex w-full cursor-pointer flex-wrap gap-1.5 rounded-xl p-1 -m-1"
      >
        {winners.map((raw) => {
          const handle = normalizeUsername(raw);
          if (!handle) return null;
          return (
            <UserChip
              key={handle}
              handle={handle}
              pillClass="border-white/75 bg-white/75 hover:bg-white/95 text-slate-800"
            />
          );
        })}
      </div>
    );
  }

  const hiddenCount = Math.max(0, winners.length - COMPACT_AVATARS_LIMIT);
  const expandLabel = hiddenCount > 0 ? `+${hiddenCount}` : `+${winners.length}`;

  return (
    <div className="flex min-h-[42px] items-center justify-between gap-2 rounded-xl border border-white/60 bg-white/45 px-3 py-1.5">
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <span className="truncate text-xs font-semibold text-slate-700 sm:text-sm">
          Solved by
        </span>
        <div className="flex shrink-0 -space-x-1.5">
          {winners.slice(0, COMPACT_AVATARS_LIMIT).map((raw) => {
            const handle = normalizeUsername(raw);
            return <InstagramAvatar key={handle} handle={handle} size="xs" />;
          })}
        </div>
      </div>

      <button
        type="button"
        onClick={() => setExpanded(true)}
        aria-label={`Show ${winners.length} solvers`}
        className="inline-flex min-h-[30px] shrink-0 items-center justify-center rounded-full border border-gray-100/90 bg-white/90 px-2.5 text-xs font-bold text-blue-950 shadow-2xs transition-colors hover:bg-blue-50"
      >
        {expandLabel}
      </button>
    </div>
  );
}
