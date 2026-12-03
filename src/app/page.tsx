import { DevDataReloader } from "@/components/DevDataReloader";
import { PageIntro } from "@/components/PageIntro";
import { computeLeaderboard, partitionAdventDays } from "@/lib/advent";
import { loadAdventData } from "@/lib/advent-server";
import { normalizeUsername } from "@/lib/username";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const data = await loadAdventData();
  const leaderboard = computeLeaderboard(data);
  const { currentDay, completedDays } = partitionAdventDays(data.days);
  const normalizedHost = data.hostHandle ? normalizeUsername(data.hostHandle) : "";
  const submitGuessUrl =
    data.submitGuessUrl?.trim() ||
    (normalizedHost ? `https://ig.me/m/${encodeURIComponent(normalizedHost)}` : undefined);

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-gradient-to-b from-[#FFFDF9] via-[#F7FAFC] to-[#FFF9F2]">
      {process.env.NODE_ENV === "development" && <DevDataReloader />}

      <PageIntro
        title={data.title}
        leaderboard={leaderboard}
        currentDay={currentDay}
        completedDays={completedDays}
        submitGuessUrl={submitGuessUrl}
      />
    </div>
  );
}
