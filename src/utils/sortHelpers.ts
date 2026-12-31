const defaultCollator = new Intl.Collator();
const baseCollator = new Intl.Collator(undefined, { sensitivity: "base" });

export function compareIsoDateAsc(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function compareIsoDateDesc(a: string, b: string): number {
  return b < a ? -1 : b > a ? 1 : 0;
}

export function compareLocaleStrings(a: string, b: string): number {
  return a === b ? 0 : defaultCollator.compare(a, b);
}

export function compareBaseStrings(a: string, b: string): number {
  return a === b ? 0 : baseCollator.compare(a, b);
}
