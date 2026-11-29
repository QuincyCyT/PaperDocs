import type { DocumentRecord } from '../types/dms';

/**
 * Generates the next sequential record IDs for the current calendar year.
 * Sequences are scoped per year so a new year starts fresh at 0001.
 */
export function nextRecordIds(
  documents: DocumentRecord[],
  count: number,
  now: Date = new Date()
): string[] {
  if (count <= 0) return [];

  const prefix = `DOC-${now.getFullYear()}-`;
  let highest = 0;

  for (const doc of documents) {
    if (!doc.recordId.startsWith(prefix)) continue;
    const sequence = Number.parseInt(doc.recordId.slice(prefix.length), 10);
    if (Number.isFinite(sequence) && sequence > highest) {
      highest = sequence;
    }
  }

  return Array.from({ length: count }, (_, index) => {
    const sequence = String(highest + index + 1).padStart(4, '0');
    return `${prefix}${sequence}`;
  });
}

/** Extracts the four-digit year from a record ID, falling back when absent. */
export function recordYear(recordId: string, fallback: number = new Date().getFullYear()): string {
  const match = /^DOC-(\d{4})-/.exec(recordId);
  return match?.[1] ?? String(fallback);
}
