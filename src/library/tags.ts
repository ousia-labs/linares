export interface TagSelection {
  selected: string[];
  draft: string;
}

export function resolveTags(value: TagSelection, existing: string[]): string[] {
  const added = value.draft.split(",").map((tag) => tag.trim()).filter(Boolean).map((tag) =>
    existing.find((candidate) => candidate.toLowerCase() === tag.toLowerCase()) ?? tag,
  );
  const tags = [...new Set([...value.selected, ...added])];
  if (tags.length > 8 || tags.some((tag) => !tag.trim() || [...tag].length > 32 || tag.trim() !== tag)) {
    throw new Error("Use up to 8 tags of 1-32 characters.");
  }
  return tags;
}
