import {describe, expect, it} from "vitest";
import {resolveTags} from "./tags";

describe("tag selection", () => {
  it("combines multiple selections and comma-separated drafts without duplicates", () => {
    expect(resolveTags({selected: ["Club"], draft: " Practice, Club, Endgame, "}, ["Club", "Endgame"])).toEqual(["Club", "Practice", "Endgame"]);
  });
  it("reuses an existing spelling when a tag is typed with different casing", () => {
    expect(resolveTags({selected: [], draft: "club night, CLUB NIGHT"}, ["Club night"])).toEqual(["Club night"]);
  });
  it("preserves the first spelling in a new position before its tags exist in storage", () => {
    expect(resolveTags({selected: ["Club"], draft: "club, League, LEAGUE"}, [])).toEqual(["Club", "League"]);
  });
  it("does not select any existing tag without an explicit selection or draft", () => {
    expect(resolveTags({selected: [], draft: ""}, ["Tournament", "Club"])).toEqual([]);
    expect(resolveTags({selected: ["Club"], draft: "Final round"}, [])).toEqual(["Club", "Final round"]);
  });
  it("rejects excess or oversized tags without changing the selection", () => {
    const selected = Array.from({length: 8}, (_, index) => `Tag ${index}`);
    expect(() => resolveTags({selected, draft: "Another"}, [])).toThrow("8 tags");
    expect(selected).toHaveLength(8);
    expect(() => resolveTags({selected: [], draft: "a".repeat(33)}, [])).toThrow("32 characters");
    expect(resolveTags({selected: [], draft: "\u{20000}".repeat(32)}, [])).toEqual(["\u{20000}".repeat(32)]);
  });
});
