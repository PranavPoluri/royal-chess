import { OnlineLobby } from "@/components/matchmaking/Lobbies";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Online Multiplayer · Royal Chess" };
export const dynamic = "force-dynamic";

export default async function OnlinePage({ searchParams }: { searchParams: Promise<{ fee?: string }> }) {
  const params = await searchParams;
  const fee = Number(params.fee ?? 0);
  return (
    <div>
      <PageHeader
        eyebrow="Global arena"
        title="Online Multiplayer"
        subtitle="Ranked, casual and nine coin chambers. Pairing is rating-aware and every move, clock tick and payout is settled by the server."
      />
      <OnlineLobby initialFee={Number.isFinite(fee) ? fee : 0} />
    </div>
  );
}
