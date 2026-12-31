import type { Tag, Transaction } from "../types/finance";

export const TAG_COLOR_PALETTE = [
  "#2563eb", // blue-600
  "#0891b2", // cyan-600
  "#059669", // emerald-600
  "#7c3aed", // violet-600
  "#d97706", // amber-600
  "#e11d48", // rose-600
  "#ea580c", // orange-600
  "#4f46e5", // indigo-600
  "#0d9488", // teal-600
  "#db2777", // pink-600
] as const;

export function normalizeTagName(name: string): string {
  return name.trim().replace(/\s+/g, " ");
}

export function compareTagsByName(a: Tag, b: Tag): number {
  return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
}

export function findTagByName(tags: Tag[], name: string): Tag | undefined {
  const normalized = normalizeTagName(name).toLowerCase();
  if (!normalized) return undefined;
  return tags.find(
    (t) => normalizeTagName(t.name).toLowerCase() === normalized,
  );
}

export function getTagColor(tag: Tag, fallbackIndex = 0): string {
  if (tag.color && /^#[0-9a-fA-F]{3,8}$/.test(tag.color)) {
    return tag.color;
  }
  return TAG_COLOR_PALETTE[Math.abs(fallbackIndex) % TAG_COLOR_PALETTE.length];
}

export function pickNextTagColor(existingTags: Tag[]): string {
  return TAG_COLOR_PALETTE[existingTags.length % TAG_COLOR_PALETTE.length];
}

export function getTransactionTagIds(tx: Transaction): string[] {
  return Array.isArray(tx.tagIds) ? tx.tagIds : [];
}
