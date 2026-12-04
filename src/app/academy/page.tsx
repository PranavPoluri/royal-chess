import { AcademyExplorer, PuzzleGallery } from "@/components/content/Explorers";
import { PageHeader, Panel, SectionTitle } from "@/components/ui";

export const metadata = { title: "Chess Academy · Royal Chess" };

export default function AcademyPage() {
  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="The royal academy"
        title="Chess Academy"
        subtitle="Every piece, every rule and the tactical patterns that win games. Interactive boards let you try the position yourself — progress is saved to your profile."
      />
      <AcademyExplorer />
      <Panel>
        <SectionTitle>Puzzle gallery · mate in one</SectionTitle>
        <PuzzleGallery />
      </Panel>
      <Panel>
        <SectionTitle>Tactical themes in the curriculum</SectionTitle>
        <div className="flex flex-wrap gap-1.5">
          {["Fork", "Pin", "Skewer", "Discovered attack", "Double check", "Deflection", "Decoys", "Sacrifice", "Back-rank mate", "Smothered mate", "Opposition", "Zugzwang"].map((theme) => (
            <span key={theme} className="chip">{theme}</span>
          ))}
        </div>
        <p className="mt-2 text-[0.76rem] leading-snug text-cream-300/60">
          Lessons combine an illustrated explanation, the key legal details and a playable demonstration. The engine validates your attempts so you learn the correct geometry of each idea.
        </p>
      </Panel>
    </div>
  );
}
