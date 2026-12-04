import LocalGame from "@/components/game/LocalGame";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Play With Computer · Royal Chess" };

export default function ComputerPage() {
  return (
    <div>
      <PageHeader
        eyebrow="Single combat"
        title="Play the Royal Engine"
        subtitle="Five genuinely different search strengths — no random blunders. Runs fully offline in your browser with complete official rules, clocks and rematches."
      />
      <LocalGame mode="computer" />
    </div>
  );
}
