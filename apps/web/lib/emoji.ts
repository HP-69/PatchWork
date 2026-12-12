import type { CompletionSource } from "@codemirror/autocomplete";

const EMOJI: Record<string, string> = {
  smile: "😄", laughing: "😆", joy: "😂", wink: "😉", heart_eyes: "😍", thinking: "🤔",
  sunglasses: "😎", cry: "😢", scream: "😱", party: "🥳", eyes: "👀", wave: "👋",
  thumbsup: "👍", thumbsdown: "👎", clap: "👏", pray: "🙏", muscle: "💪", ok_hand: "👌",
  heart: "❤️", broken_heart: "💔", fire: "🔥", sparkles: "✨", star: "⭐", zap: "⚡",
  tada: "🎉", rocket: "🚀", bulb: "💡", bug: "🐛", wrench: "🔧", hammer: "🔨",
  lock: "🔒", key: "🔑", mag: "🔍", memo: "📝", book: "📖", bookmark: "🔖",
  pushpin: "📌", calendar: "📅", clock: "🕒", hourglass: "⏳", chart: "📈", package: "📦",
  check: "✅", x: "❌", warning: "⚠️", question: "❓", exclamation: "❗", info: "ℹ️",
  coffee: "☕", pizza: "🍕", cake: "🎂", sun: "☀️", moon: "🌙", rainbow: "🌈",
  tree: "🌳", dog: "🐶", cat: "🐱", otter: "🦦", ship: "🚢", globe: "🌍",
};

const options = Object.entries(EMOJI).map(([name, emoji]) => ({
  label: `:${name}:`,
  detail: emoji,
  apply: emoji,
}));

/** Typing `:` and a letter suggests emoji by name. */
export const emojiCompletion: CompletionSource = (context) => {
  const match = context.matchBefore(/(^|\s):\w+$/);
  if (!match) return null;
  return { from: match.from + match.text.indexOf(":"), options, validFor: /^:\w*:?$/ };
};
