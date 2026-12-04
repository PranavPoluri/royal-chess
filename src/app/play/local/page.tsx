import LocalGame from "@/components/game/LocalGame";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Offline Chess With Friends · Royal Chess" };

export default function LocalPage() {
  return (
    <div>
      <PageHeader
        eyebrow="One board, two crowns"
        title="Offline Chess With Friends"
        subtitle="Share the device. Rotate the board, set the clock, undo casual moves and enforce every official rule — castling, en passant, promotion, draw rules and checkmate."
      />
      <LocalGame mode="local" />
    </div>
  );
}
