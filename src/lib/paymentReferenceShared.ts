/** Reference numbers as compared: trimmed, inner spaces removed, upper case. */
export function comparableReference(value: unknown) {
  return String(value ?? "").replace(/\s+/g, "").toUpperCase();
}

/**
 * Only real transaction ids are worth checking. Short entries such as "cash",
 * "1" or "NA" are typed on many payments and would warn every time.
 */
export function isCheckableReference(reference: string) {
  if (reference.length < 6) return false;
  if (/^(CASH|NA|N\/A|NONE|NIL|PAID|RECORDED|-+)$/i.test(reference)) return false;
  return /\d/.test(reference);
}

export function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
