import { OpeningsExplorer } from "@/components/content/Explorers";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Openings & Traps · Royal Chess" };

export default function OpeningsPage() {
  return (
    <div>
      <PageHeader
        eyebrow="Verified theory"
        title="Openings & Traps"
        subtitle="Sixteen main lines for White and Black plus eight notorious traps. Every move sequence is validated with a real chess engine on every build before it is published."
      />
      <OpeningsExplorer />
    </div>
  );
}
