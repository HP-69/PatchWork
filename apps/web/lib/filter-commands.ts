/** Keep items whose label contains every typed word, putting those that start with one first. */
export function filterCommands<T extends { label: string }>(items: T[], query: string): T[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return items;
  const starts = (item: T) => (item.label.toLowerCase().startsWith(words[0]) ? 0 : 1);
  return items
    .filter(({ label }) => words.every((word) => label.toLowerCase().includes(word)))
    .sort((a, b) => starts(a) - starts(b));
}
