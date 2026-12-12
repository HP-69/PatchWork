export interface TextStats {
  words: number;
  characters: number;
  /** Reading time in minutes, at least 1 for any text. */
  minutes: number;
}

const WORDS_PER_MINUTE = 220;
const segmenter = new Intl.Segmenter(undefined, { granularity: "word" });

/** Uses the browser's word segmentation, so languages written without spaces count correctly. */
export function textStats(text: string): TextStats {
  let words = 0;
  for (const { isWordLike } of segmenter.segment(text)) if (isWordLike) words++;
  let characters = 0;
  for (let i = 0; i < text.length; i += text.codePointAt(i)! > 0xffff ? 2 : 1) characters++;
  return { words, characters, minutes: Math.ceil(words / WORDS_PER_MINUTE) };
}
