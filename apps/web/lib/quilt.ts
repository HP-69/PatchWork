export const QUILT_COLORS = ["#2f4a8a", "#d9a441", "#a8402f", "#3f6b45", "#76407c", "#4a8a94"];

export interface QuiltPiece {
  /** Two triangles, as SVG paths in a cell of 10 by 10 units. */
  paths: [string, string];
  colors: [string, string];
}

/** FNV-1a, then a small generator, so similar ids still look different. */
function generator(seed: string): () => number {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 0x01000193);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
    h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
    return ((h ^= h >>> 15) >>> 0) / 2 ** 32;
  };
}

/** A pattern of half-square triangles, always the same for the same seed. */
export function quilt(seed: string, columns: number, rows: number): QuiltPiece[] {
  const random = generator(seed);
  return Array.from({ length: columns * rows }, (_, i) => {
    const x = (i % columns) * 10;
    const y = Math.floor(i / columns) * 10;
    const first = Math.floor(random() * QUILT_COLORS.length);
    const offset = 1 + Math.floor(random() * (QUILT_COLORS.length - 1));
    const [tl, tr, bl, br] = [`${x} ${y}`, `${x + 10} ${y}`, `${x} ${y + 10}`, `${x + 10} ${y + 10}`];
    return {
      paths:
        random() < 0.5
          ? [`M${tl}L${tr}L${bl}z`, `M${tr}L${br}L${bl}z`]
          : [`M${tl}L${tr}L${br}z`, `M${tl}L${br}L${bl}z`],
      colors: [
        QUILT_COLORS[first],
        QUILT_COLORS[(first + offset) % QUILT_COLORS.length],
      ],
    };
  });
}
