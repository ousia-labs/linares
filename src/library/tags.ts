export interface TagSelection {
  selected: string[];
  draft: string;
}

// Store stable colour names. Only the built-in tags follow the interface language.
export const colorTags = ["White", "Black"];
type Translate = (source: string) => string;

export function tagLabel(tag: string, t: Translate): string {
  return colorTags.includes(tag) ? t(tag) : tag;
}

function addTag(tags: string[], tag: string): string[] {
  if (tags.includes(tag)) return tags;
  return colorTags.includes(tag) ? [tag, ...tags.filter(item => !colorTags.includes(item))] : [...tags, tag];
}

export function toggleTag(tags: string[], tag: string): string[] {
  return tags.includes(tag) ? tags.filter(item => item !== tag) : addTag(tags, tag);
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
