import GauntletGame from "@/components/arcade/GauntletGame";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "The King's Gauntlet · Royal Chess" };

export default function GauntletPage() {
  return (
    <div>
      <PageHeader
        eyebrow="Royal arcade"
        title="The King's Gauntlet"
        subtitle="Sixty seconds of mate-in-one puzzles. Build combos, chase the local high-score wall and submit your run to the global ladder. Enter to start, P to pause, R to restart."
      />
      <GauntletGame />
    </div>
  );
}
