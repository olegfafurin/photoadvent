"use client";

import { useState, type MouseEvent, type ReactNode } from "react";
import { getOrderedSolvers } from "@/lib/advent";
import { normalizeUsername } from "@/lib/username";
import { InstagramAvatar } from "./InstagramAvatar";

const DEFAULT_COMPACT_SHOW_COUNT = 2;

function isInteractiveTarget(target: EventTarget | null): boolean {
  return target instanceof Element && Boolean(target.closest("a, button"));
}

function LightningIcon({ className = "h-3 w-3" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M9.5 1.25 3.75 8.75h4.1L6.5 14.75l5.75-7.5h-4.1L9.5 1.25Z" />
    </svg>
  );
}

export function UserChip({
  handle,
  displayName,
  isFirstSolver = false,
  firstSolveCount,
  pillClass = "border-white/70 bg-white/75 hover:bg-white/95 text-slate-900",
}: {
  handle: string;
  displayName?: string;
  isFirstSolver?: boolean;
  firstSolveCount?: number;
  pillClass?: string;
}) {
  const normalized = normalizeUsername(handle);
  if (!normalized) return null;

  const hasCountBadge =
    typeof firstSolveCount === "number" && firstSolveCount > 0;
  const showLightningBadge = isFirstSolver || hasCountBadge;
  const showCount = hasCountBadge && firstSolveCount > 1;

  const baseTitle = displayName
    ? `${displayName} (@${normalized})`
    : `@${normalized}`;
  const titleParts = [baseTitle];
  if (isFirstSolver) {
    titleParts.push("First to solve");
  } else if (hasCountBadge) {
    titleParts.push(
      `First to solve ${firstSolveCount} ${firstSolveCount === 1 ? "time" : "times"}`
    );
  }

  return (
    <a
      href={`https://www.instagram.com/${encodeURIComponent(normalized)}/`}
      target="_blank"
      rel="noopener noreferrer"
      title={titleParts.join(" • ")}
      className={`inline-flex min-h-[36px] items-center ${
        showCount ? "gap-2.5" : "gap-2"
      } rounded-full border py-1 pl-1.5 pr-3 text-sm font-medium transition-colors ${pillClass}`}
    >
      <span className="relative inline-flex shrink-0">
        <InstagramAvatar handle={normalized} size="sm" />
        {showLightningBadge && (
          <span
            aria-label={
              hasCountBadge
                ? `First to solve ${firstSolveCount} ${firstSolveCount === 1 ? "time" : "times"}`
                : "First to solve"
            }
              className={`absolute -bottom-0.5 inline-flex h-3 items-center justify-center rounded-full border border-white/40 bg-amber-300/90 text-white/90 backdrop-blur-none shadow-sm ${
              showCount
                ? "-right-2 px-[2.5px] text-[7px] font-extrabold leading-none tracking-tighter tabular-nums"
                : "-right-1.5 w-3.5"
            }`}
          >

            <LightningIcon
              className={`h-2 w-2 drop-shadow-[0_1px_1px_rgba(15,23,42,0.6)] ${
                showCount ? "-ml-[1px]" : ""
              }`}
            />
            {showCount && (
              <span className="drop-shadow-[0_1px_1px_rgba(15,23,42,0.6)]">
                {firstSolveCount}
              </span>
            )}
          </span>
        )}
      </span>
      <span className="max-w-[170px] truncate">@{normalized}</span>
    </a>
  );
}

export interface ChipUserItem {
  handle: string;
  displayName?: string;
  isFirstSolver?: boolean;
  firstSolveCount?: number;
}

/**
 * Displays up to `compactCount` user chips + a `+{remaining}` button when more users share a group,
 * or all chips immediately when fewer than or equal to `compactCount`.
 * Tapping empty space inside the expanded container compacts the list back.
 */
export function ExpandableChipGroup({
  users,
  compactCount = DEFAULT_COMPACT_SHOW_COUNT,
  prefix,
  pillClass,
  expandButtonClass = "border-slate-300/80 bg-white/80 hover:bg-white text-slate-800",
}: {
  users: ChipUserItem[];
  compactCount?: number;
  prefix?: ReactNode;
  pillClass?: string;
  expandButtonClass?: string;
}) {
  const [expanded, setExpanded] = useState(false);

  if (users.length === 0) return null;

  const isExpandable = users.length > compactCount;
  const showAll = expanded || !isExpandable;
  const visible = showAll ? users : users.slice(0, compactCount);
  const remaining = users.length - compactCount;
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
      {prefix}
      {visible.map((user) => (
        <UserChip
          key={normalizeUsername(user.handle)}
          handle={user.handle}
          displayName={user.displayName}
          isFirstSolver={user.isFirstSolver}
          firstSolveCount={user.firstSolveCount}
          pillClass={pillClass}
        />
      ))}
      {!showAll && remaining > 0 && (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          aria-label={`Show ${remaining} more ${remaining === 1 ? "player" : "players"}`}
          className={`inline-flex min-h-[36px] items-center justify-center rounded-full border px-3 text-sm font-bold transition-colors ${expandButtonClass}`}
        >
          +{remaining}
        </button>
      )}
    </div>
  );
}

/**
 * Unified "Solved by" section for both current and previous days:
 * - Empty list: renders "Not solved".
 * - Solved: "Solved by" prefix, full tile for the first solver (with lightning badge),
 *   and "+N" button (where N = total solvers - 1) if additional users solved it.
 */
export function DaySolvers({ winners }: { winners: string[] }) {
  const solvers = getOrderedSolvers(winners);

  if (solvers.length === 0) {
    return (
      <p className="text-xs font-medium text-slate-500 sm:text-sm">
        Not solved
      </p>
    );
  }

  return (
    <ExpandableChipGroup
      users={solvers}
      compactCount={1}
      prefix={
        <span className="text-xs font-semibold text-slate-700 sm:text-sm">
          Solved by
        </span>
      }
      pillClass="border-slate-200/90 bg-white/80 hover:bg-white text-slate-800"
    />
  );
}
