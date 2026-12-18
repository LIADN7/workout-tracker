/**
 * Random UUID v4. Uses `getRandomValues` because `crypto.randomUUID` is missing on plain-HTTP
 * origins, such as a phone opening a development build over the local network.
 */
export function createId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join('-');
}

/**
 * Short random identifier such as `s-3fa9c2e1`: the prefix names what it identifies. Lower-case
 * hexadecimal, so it is a valid slug. Collisions are only possible within one program, where ids
 * are checked for uniqueness anyway; the longer form is used for whole programs.
 */
export function createShortId(prefix: string, bytes = 4): string {
  const hex = [...crypto.getRandomValues(new Uint8Array(bytes))]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
  return `${prefix}-${hex}`;
}

/** Calendar date (`YYYY-MM-DD`) of an instant in the given IANA time zone. */
export function localDateOf(epochMs: number, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    calendar: 'gregory',
    numberingSystem: 'latn',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(epochMs);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((candidate) => candidate.type === type)?.value ?? '';
  return `${part('year').padStart(4, '0')}-${part('month')}-${part('day')}`;
}
