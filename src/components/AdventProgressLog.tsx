"use client";

import { useEffect, useState } from "react";
import { Send, X, ZoomIn } from "lucide-react";
import type { AdventDay } from "@/lib/advent";
import { CurrentDaySolvers, ExpandableSolvers } from "./UserChipList";

interface AdventProgressLogProps {
  currentDay: AdventDay | null;
  completedDays: AdventDay[];
  submitGuessUrl?: string;
  settled?: boolean;
}

function CompletedDayCard({
  day,
  onOpenPhoto,
}: {
  day: AdventDay;
  onOpenPhoto: (day: AdventDay) => void;
}) {
  const winners = day.winners ?? [];

  return (
    <article className="glass-subcard rounded-2xl border border-white/70 p-3.5 shadow-sm transition-shadow hover:shadow-md sm:p-4">
      <div className="flex items-center gap-3.5">
        <button
          type="button"
          onClick={() => onOpenPhoto(day)}
          aria-label={`Zoom Day ${day.day} photo (${day.country ?? "Answer"})`}
          className="group relative shrink-0 overflow-hidden rounded-xl border border-white/80 bg-slate-100"
        >
          <img
            src={day.photo}
            alt={`Day ${day.day} photo (${day.country ?? "Answer"})`}
            loading="lazy"
            className="block h-24 w-auto max-w-[44vw] object-cover transition-transform duration-300 group-hover:scale-105 sm:h-28 sm:max-w-[180px]"
          />
          <span className="absolute bottom-1 right-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-slate-900/65 text-white opacity-90 transition-opacity group-hover:opacity-100">
            <ZoomIn className="h-3 w-3" aria-hidden="true" />
          </span>
        </button>

        <div className="min-w-0 flex-1">
          <span className="text-xs font-semibold text-slate-600">
            Day {day.day}
          </span>
          <h4 className="mt-0.5 text-base font-bold text-slate-900 sm:text-lg">
            {day.country}
          </h4>
        </div>
      </div>

      {winners.length > 0 ? (
        <div className="mt-3 border-t border-white/60 pt-2.5">
          <CurrentDaySolvers winners={winners} />
        </div>
      ) : (
        <div className="mt-3 border-t border-white/60 pt-2.5">
          <p className="text-xs font-medium text-slate-500">Unsolved</p>
        </div>
      )}
    </article>
  );
}

export function AdventProgressLog({
  currentDay,
  completedDays,
  submitGuessUrl,
  settled = true,
}: AdventProgressLogProps) {
  const [lightboxDay, setLightboxDay] = useState<AdventDay | null>(null);

  useEffect(() => {
    if (!lightboxDay) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setLightboxDay(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxDay]);

  const currentSolvers = currentDay?.winners ?? [];
  const currentDayDelay = "780ms";
  const previousDaysDelay = currentDay ? "1000ms" : "780ms";

  return (
    <section aria-labelledby="progress-log-heading" className="space-y-5">
      {/* Today's Orientation-Aware Photo */}
      {currentDay && (
        <div
          className={`glass-section rounded-3xl p-4 transition-all duration-500 ease-out sm:p-6 ${
            settled
              ? "translate-y-0 opacity-100"
              : "pointer-events-none translate-y-4 opacity-0"
          }`}
          style={{ transitionDelay: settled ? currentDayDelay : "0ms" }}
        >
          <h2
            id="progress-log-heading"
            className="mb-4 text-center text-xl font-bold tracking-tight text-slate-900 sm:text-2xl"
          >
            Day {currentDay.day}
          </h2>

          <div className="w-full sm:flex sm:justify-center">
            <button
              type="button"
              onClick={() => setLightboxDay(currentDay)}
              className="group relative block w-full overflow-hidden rounded-2xl border border-white/80 bg-slate-100 shadow-xs sm:w-auto sm:max-w-full"
              aria-label={`Open full view of Day ${currentDay.day} photo`}
            >
              <img
                src={currentDay.photo}
                alt={`Day ${currentDay.day} photo`}
                className="block h-auto w-full sm:max-h-[560px] sm:w-auto sm:max-w-full"
              />
              <span className="absolute bottom-3 right-3 inline-flex h-8 w-8 items-center justify-center rounded-full bg-slate-900/70 text-white backdrop-blur-xs transition-transform group-hover:scale-105">
                <ZoomIn className="h-4 w-4" aria-hidden="true" />
              </span>
            </button>
          </div>

          {submitGuessUrl && (
            <div className="mt-4 flex justify-center">
              <a
                href={submitGuessUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-full bg-gray-100 px-5 py-2 text-sm font-bold text-gray-900 shadow-sm transition-colors hover:bg-gray-200 active:bg-gray-300"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>Submit a guess</span>
              </a>
            </div>
          )}

          {currentSolvers.length > 0 && (
            <div className="mt-4 border-t border-white/60 pt-3">
              <CurrentDaySolvers winners={currentSolvers} />
            </div>
          )}
        </div>
      )}

      {/* History of Previous Days */}
      {completedDays.length > 0 && (
        <div
          className={`glass-section rounded-3xl p-4 transition-all duration-500 ease-out sm:p-6 ${
            settled
              ? "translate-y-0 opacity-100"
              : "pointer-events-none translate-y-4 opacity-0"
          }`}
          style={{ transitionDelay: settled ? previousDaysDelay : "0ms" }}
        >
          <h3 className="mb-4 text-center text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            Previous Days
          </h3>

          <div className="space-y-3">
            {completedDays.map((day) => (
              <CompletedDayCard
                key={day.day}
                day={day}
                onOpenPhoto={setLightboxDay}
              />
            ))}
          </div>
        </div>
      )}

      {/* Orientation-Aware Lightbox Modal (tapping expanded picture closes it) */}
      {lightboxDay && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Day ${lightboxDay.day} photo preview`}
          onClick={() => setLightboxDay(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-3 backdrop-blur-xs sm:p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-fit max-w-full overflow-hidden rounded-2xl bg-white/95 shadow-2xl backdrop-blur-md"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-slate-900">
                  Day {lightboxDay.day}
                </span>
                {lightboxDay.country && (
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                    {lightboxDay.country}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setLightboxDay(null)}
                aria-label="Close photo preview"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-700 transition-colors hover:bg-slate-200"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setLightboxDay(null)}
              aria-label="Close expanded photo"
              className="block w-fit max-w-full cursor-zoom-out bg-slate-900"
            >
              <img
                src={lightboxDay.photo}
                alt={`Day ${lightboxDay.day} photo`}
                className="mx-auto block h-auto w-auto max-h-[82dvh] max-w-[calc(100vw-1.5rem)] object-contain sm:max-w-[calc(100vw-3rem)]"
              />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
