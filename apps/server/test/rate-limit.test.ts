import { expect, test } from "vitest";
import { RateLimit } from "../src/rate-limit";

test("allows a burst, then refills over time", () => {
  const limit = new RateLimit(3, 10, 0);
  expect([1, 2, 3, 4].map(() => limit.take(0))).toEqual([true, true, true, false]);
  expect(limit.take(100)).toBe(true);
  expect(limit.take(100)).toBe(false);
  expect([1, 2, 3, 4].map(() => limit.take(60_000))).toEqual([true, true, true, false]);
});
