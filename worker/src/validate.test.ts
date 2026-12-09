import { describe, expect, it } from "vitest";
import { validateWatchlist } from "./validate";

const ok = () => ({ name: "A", queries: ["q"], must: ["x"] });

describe("validateWatchlist", () => {
  it("accepts a valid list", () => {
    expect(validateWatchlist([{ ...ok(), max_price_jpy: 1000, any: ["y"], exclude: ["z"] }])).toBeNull();
  });
  it("rejects non-list and empty list", () => {
    expect(validateWatchlist({})).not.toBeNull();
    expect(validateWatchlist([])).not.toBeNull();
    expect(validateWatchlist(null)).not.toBeNull();
  });
  it("rejects a non-object group", () => {
    expect(validateWatchlist([1])).not.toBeNull();
    expect(validateWatchlist([[]])).not.toBeNull();
    expect(validateWatchlist([null])).not.toBeNull();
  });
  it("rejects missing or blank name", () => {
    expect(validateWatchlist([{ ...ok(), name: "" }])).not.toBeNull();
    expect(validateWatchlist([{ ...ok(), name: "  " }])).not.toBeNull();
    expect(validateWatchlist([{ ...ok(), name: 3 }])).not.toBeNull();
  });
  it("rejects duplicate names", () => {
    expect(validateWatchlist([ok(), ok()])).toMatch(/duplicate/i);
  });
  it("rejects bad queries", () => {
    expect(validateWatchlist([{ ...ok(), queries: [] }])).not.toBeNull();
    expect(validateWatchlist([{ ...ok(), queries: [""] }])).not.toBeNull();
    expect(validateWatchlist([{ ...ok(), queries: [" "] }])).not.toBeNull();
    expect(validateWatchlist([{ ...ok(), queries: "q" }])).not.toBeNull();
    expect(validateWatchlist([{ name: "A", must: ["x"] }])).not.toBeNull();
  });
  it("rejects bad max_price_jpy", () => {
    for (const v of [true, 0, -5, 1.5, "100"]) {
      expect(validateWatchlist([{ ...ok(), max_price_jpy: v }])).not.toBeNull();
    }
  });
  it("accepts null/absent max_price_jpy", () => {
    expect(validateWatchlist([{ ...ok(), max_price_jpy: null }])).toBeNull();
  });
  it("rejects bad must/any/exclude", () => {
    for (const f of ["must", "any", "exclude"]) {
      expect(validateWatchlist([{ ...ok(), [f]: "x" }])).not.toBeNull();
      expect(validateWatchlist([{ ...ok(), [f]: [""] }])).not.toBeNull();
      expect(validateWatchlist([{ ...ok(), [f]: [1] }])).not.toBeNull();
    }
  });
  it("rejects explicit null rule fields", () => {
    for (const f of ["must", "any", "exclude"]) {
      expect(validateWatchlist([{ ...ok(), [f]: null }])).not.toBeNull();
    }
  });
  it("rejects empty must and any", () => {
    expect(validateWatchlist([{ name: "A", queries: ["q"] }])).not.toBeNull();
    expect(validateWatchlist([{ name: "A", queries: ["q"], must: [], any: [] }])).not.toBeNull();
  });
  it("accepts any without must", () => {
    expect(validateWatchlist([{ name: "A", queries: ["q"], any: ["y"] }])).toBeNull();
  });
});
