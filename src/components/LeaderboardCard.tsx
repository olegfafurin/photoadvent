"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import type { LeaderboardSummary, MedalRow, MedalTier } from "@/lib/advent";
import { MedalIcon } from "./MedalIcon";
import { ExpandableChipGroup } from "./UserChipList";

interface LeaderboardCardProps {
  leaderboard: LeaderboardSummary;
}

const MEDAL_STYLES: Record<
  MedalTier,
  {
    label: string;
    container: string;
    scoreBadge: string;
    pill: string;
    expandBtn: string;
  }
> = {
  gold: {
    label: "Gold",
    container:
      "border-amber-300/75 bg-gradient-to-br from-amber-50/75 via-yellow-50/60 to-amber-100/50 shadow-sm shadow-amber-900/5 backdrop-blur-md",
    scoreBadge: "bg-amber-200/75 text-amber-950 border border-amber-300/80",
    pill: "border-amber-200/90 bg-white/80 hover:bg-white text-slate-900",
    expandBtn:
      "border-amber-300/90 bg-amber-100/85 hover:bg-amber-200/85 text-amber-950",
  },
  silver: {
    label: "Silver",
    container:
      "border-slate-300/75 bg-gradient-to-br from-slate-50/75 via-white/60 to-slate-100/70 shadow-sm shadow-slate-900/5 backdrop-blur-md",
    scoreBadge: "bg-slate-200/75 text-slate-800 border border-slate-300/80",
    pill: "border-slate-200/90 bg-white/80 hover:bg-white text-slate-900",
    expandBtn:
      "border-slate-300/90 bg-slate-100/90 hover:bg-slate-200/90 text-slate-800",
  },
  bronze: {
    label: "Bronze",
    container:
      "border-orange-300/70 bg-gradient-to-br from-orange-50/70 via-amber-50/45 to-orange-100/50 shadow-sm shadow-orange-900/5 backdrop-blur-md",
    scoreBadge: "bg-orange-200/70 text-orange-950 border border-orange-300/80",
    pill: "border-orange-200/90 bg-white/80 hover:bg-white text-slate-900",
    expandBtn:
      "border-orange-300/90 bg-orange-100/85 hover:bg-orange-200/85 text-orange-950",
  },
};

function MedalTierRow({ row }: { row: MedalRow }) {
  const style = MEDAL_STYLES[row.medal];

  return (
    <div
      className={`rounded-2xl border p-3.5 sm:p-4 transition-all ${style.container}`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <MedalIcon tier={row.medal} className="h-9 w-9 sm:h-10 sm:w-10" />
          <h3 className="text-sm font-bold tracking-tight text-slate-900 sm:text-base">
            {style.label}
          </h3>
        </div>

        <span
          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums ${style.scoreBadge}`}
        >
          {row.score !== null
            ? `${row.score} ${row.score === 1 ? "pt" : "pts"}`
            : "—"}
        </span>
      </div>

      {row.players.length > 0 && (
        <div className="mt-3">
          <ExpandableChipGroup
            users={row.players}
            pillClass={style.pill}
            expandButtonClass={style.expandBtn}
          />
        </div>
      )}
    </div>
  );
}

export function LeaderboardCard({ leaderboard }: LeaderboardCardProps) {
  const [showAll, setShowAll] = useState(false);
  const { medals, otherTiers } = leaderboard;
  const remainingCount = otherTiers.reduce((acc, t) => acc + t.players.length, 0);

  return (
    <section
      aria-labelledby="leaderboard-heading"
      className="glass-section rounded-3xl p-4 sm:p-6"
    >
      <h2
        id="leaderboard-heading"
        className="mb-4 text-center text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl"
      >
        Leaderboard
      </h2>

      <div className="space-y-3">
        {medals.map((row) => (
          <MedalTierRow key={row.medal} row={row} />
        ))}
      </div>

      {remainingCount > 0 && (
        <div className="mt-4 border-t border-white/60 pt-3">
          <button
            type="button"
            onClick={() => setShowAll((prev) => !prev)}
            aria-expanded={showAll}
            className="flex min-h-[40px] w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-white/50 hover:text-slate-900 sm:text-sm"
          >
            <span>{showAll ? "Hide others" : "Show all"}</span>
            {showAll ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          {showAll && (
            <div className="mt-2.5 space-y-2.5">
              {otherTiers.map((tier) => (
                <div
                  key={tier.rank}
                  className="glass-subcard rounded-xl border border-white/65 p-3"
                >
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700">
                      #{tier.rank}
                    </span>
                    <span className="rounded-full bg-white/85 px-2 py-0.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-200/80">
                      {tier.score} {tier.score === 1 ? "pt" : "pts"}
                    </span>
                  </div>
                  <ExpandableChipGroup
                    users={tier.players}
                    pillClass="border-slate-200/90 bg-white/80 hover:bg-white text-slate-800"
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
