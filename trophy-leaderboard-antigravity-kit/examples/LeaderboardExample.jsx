import { LeaderboardCard } from "@/components/ui/leaderboard-card";
import {
  currentUserId,
  podiumRankings,
  rankings,
} from "./leaderboard-data";

export default function LeaderboardExample() {
  return (
    <section className="mx-auto w-full max-w-4xl px-4 py-8">
      <LeaderboardCard
        title="Community Leaderboard"
        fromDate="2026-11-01"
        toDate="2026-11-07"
        currentUserId={currentUserId}
        podiumRankings={podiumRankings}
        rankings={rankings}
      />
    </section>
  );
}
