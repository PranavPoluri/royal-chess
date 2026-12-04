import OnlineGame from "@/components/game/OnlineGame";
import { PageHeader } from "@/components/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Live Board · Royal Chess" };

export default async function GamePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <div>
      <PageHeader
        eyebrow="Royal chamber"
        title="The Live Board"
        subtitle="Server-authoritative chess. Drag, tap or use the keyboard. Clocks stay synchronised across every device."
      />
      <OnlineGame gameId={id} />
    </div>
  );
}
