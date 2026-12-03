"use client";

import { useEffect, useState } from "react";
import type { AdventDay, LeaderboardSummary } from "@/lib/advent";
import { AdventProgressLog } from "./AdventProgressLog";
import { LeaderboardCard } from "./LeaderboardCard";
import { Snowfall } from "./Snowfall";

interface PageIntroProps {
  title: string;
  leaderboard: LeaderboardSummary;
  currentDay: AdventDay | null;
  completedDays: AdventDay[];
  submitGuessUrl?: string;
}

export function PageIntro({
  title,
  leaderboard,
  currentDay,
  completedDays,
  submitGuessUrl,
}: PageIntroProps) {
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setSettled(true);
      return;
    }

    const timer = setTimeout(() => {
      setSettled(true);
    }, 1000);

    return () => clearTimeout(timer);
  }, []);

  return (
    <>
      {/* Continuous cyclic background pattern with editable white-balance veil */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden bg-repeat bg-left-top"
        style={{
          backgroundImage: "url('/bg.jpg')",
          backgroundSize: "var(--bg-pattern-size, 360px) auto",
        }}
      >
        {/* Resting white-balance veil */}
        <div
          className="absolute inset-0"
          style={{
            backgroundColor:
              "rgba(var(--bg-veil-rgb, 255, 253, 249), var(--bg-veil-alpha, 0.42))",
          }}
        />
        {/* Gradual fade toward the upper bound of the page for title readability */}
        <div
          className="absolute inset-x-0 top-0 h-60"
          style={{
            background:
              "linear-gradient(to bottom, rgba(var(--bg-veil-rgb, 255, 253, 249), 0.96) 0%, rgba(var(--bg-veil-rgb, 255, 253, 249), 0.72) 45%, rgba(var(--bg-veil-rgb, 255, 253, 249), 0) 100%)",
          }}
        />
        {/* Full-screen intro fade that clears synchronously as the title moves up */}
        <div
          className={`intro-bg-veil absolute inset-0 ${
            settled ? "intro-bg-veil--settled" : ""
          }`}
          style={{
            backgroundColor: "rgba(var(--bg-veil-rgb, 255, 253, 249), 0.92)",
          }}
        />
      </div>

      {/* Tiny falling snow pieces on the background */}
      <Snowfall />

      <main className="relative mx-auto w-full max-w-2xl px-3.5 pb-12 pt-6 sm:px-6 sm:pt-10">
        <header className="mb-6 text-center sm:mb-8">
          <h1
            className={`intro-title font-ambidexter text-4xl font-normal tracking-wide text-neutral-700 sm:text-5xl ${
              settled ? "intro-title--settled" : ""
            }`}
          >
            {title}
          </h1>
        </header>

        <div className="space-y-6 sm:space-y-8">
          <div
            className={`transition-all duration-500 ease-out ${
              settled
                ? "translate-y-0 opacity-100"
                : "pointer-events-none translate-y-4 opacity-0"
            }`}
            style={{ transitionDelay: settled ? "550ms" : "0ms" }}
          >
            <LeaderboardCard leaderboard={leaderboard} />
          </div>

          <AdventProgressLog
            currentDay={currentDay}
            completedDays={completedDays}
            submitGuessUrl={submitGuessUrl}
            settled={settled}
          />
        </div>
      </main>
    </>
  );
}
