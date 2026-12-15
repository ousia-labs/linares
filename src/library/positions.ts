import type { Thread } from "../api";
import { START } from "../board/board";

export function defaultTitle(fen?: string) {
  return fen === START ? "Starting position" : "Untitled position";
}

export function recentTags(threads: Thread[]): string[] {
  const used = new Map<string, number>();
  for (const thread of threads) {
    for (const tag of thread.tags) used.set(tag, Math.max(used.get(tag) ?? 0, thread.tagsUpdatedAt));
  }
  return [...used.keys()].sort((a, b) => used.get(b)! - used.get(a)! || a.localeCompare(b));
}

export function visibleTags(tags: string[], selected: string[], expanded: boolean): string[] {
  return expanded ? tags : tags.filter((tag, index) => index < 5 || selected.includes(tag));
}

export function matchesTags(thread: Thread, selected: string[]): boolean {
  return selected.every((tag) => thread.tags.includes(tag));
}
