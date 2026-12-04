import { FriendsLobby } from "@/components/matchmaking/Lobbies";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Play With Friends · Royal Chess" };
export const dynamic = "force-dynamic";

export default async function FriendsPage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const params = await searchParams;
  return (
    <div>
      <PageHeader
        eyebrow="Private chambers"
        title="Play With Friends"
        subtitle="Generate a unique six-character code and a shareable invitation link. Waiting-room status updates live; the game begins as soon as both players are seated."
      />
      <FriendsLobby initialCode={(params.code ?? "").toUpperCase()} />
    </div>
  );
}
