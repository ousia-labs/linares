import {describe, it, expect} from "vitest";
import {matchesTags, recentTags, visibleTags} from "./positions";
import {START} from "../board/board";
import type {Thread} from "../api";

const thread: Thread = {id: "one", fen: START, initialFen: START, playerSide: "white", tags: [], tagsUpdatedAt: 0, updatedAt: 0};

describe("position library", () => {
  it("ranks tags by assignment, not conversation activity, and removes unused tags", () => {
    const threads = [
      {...thread, tags: ["Opening", "Club"], tagsUpdatedAt: 10, updatedAt: 999},
      {...thread, id: "two", tags: ["Endgame", "Club"], tagsUpdatedAt: 20, updatedAt: 20},
    ];
    expect(recentTags(threads)).toEqual(["Club", "Endgame", "Opening"]);
    expect(recentTags(threads.slice(0, 1))).toEqual(["Club", "Opening"]);
  });
  it("keeps selected tags visible when collapsed and requires every selected tag", () => {
    const tags = ["a", "b", "c", "d", "e", "f", "g"];
    expect(visibleTags(tags, ["g"], false)).toEqual(["a", "b", "c", "d", "e", "g"]);
    expect(visibleTags(tags, [], true)).toEqual(tags);
    expect(matchesTags({...thread, tags: ["Club", "Opening"]}, ["Club", "Endgame"])).toBe(false);
    expect(matchesTags({...thread, tags: ["Club", "Opening"]}, ["Club", "Opening"])).toBe(true);
    expect(matchesTags(thread, [])).toBe(true);
  });
});
