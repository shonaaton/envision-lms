/** The organisers' notes: paragraphs, and lines starting with "-" or "*" as bullets. */
export default function TournamentNotes({ text }: { text: string }) {
  const blocks: ({ type: "p"; text: string } | { type: "ul"; items: string[] })[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const bullet = line.match(/^[-*•]\s+(.*)$/);
    const last = blocks[blocks.length - 1];
    if (bullet) {
      if (last?.type === "ul") last.items.push(bullet[1]);
      else blocks.push({ type: "ul", items: [bullet[1]] });
    } else blocks.push({ type: "p", text: line });
  }
  return (
    <div className="mt-3 space-y-3 text-sm leading-7 text-brand-900/85 sm:text-[15px]">
      {blocks.map((block, index) =>
        block.type === "p" ? (
          <p key={index}>{block.text}</p>
        ) : (
          <ul key={index} className="space-y-2">
            {block.items.map((item, i) => (
              <li key={i} className="flex gap-2">
                <span aria-hidden className="mt-0.5 text-brand">♟</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        )
      )}
    </div>
  );
}
