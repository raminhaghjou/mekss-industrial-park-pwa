import { normalizeSearchText } from '../shared/utils/semantic-search.util';

export interface ParkPlace {
  name: string;
  province: string;
  city: string;
  address: string;
}

const GENERIC_WORDS = new Set(['شهرک', 'ناحیه', 'منطقه', 'صنعتی']);
/** Below this an address says nothing about where the park is ("-", the city again). */
const MIN_ADDRESS_LENGTH = 8;
/** One wrong letter counts as the same name only when the name is long enough for that to be a typo. */
const MIN_TYPO_LENGTH = 6;

const words = (value: string) => normalizeSearchText(value)
  .replace(/[آأإ]/g, 'ا')
  .replace(/ة/g, 'ه')
  .split(/[^\p{L}\p{N}]+/u)
  .filter(Boolean);
const compact = (value: string) => words(value).join('');

/** What tells one park's name from another's: no "شهرک صنعتی", no city, no spacing. */
function nameKey(name: string, city: string): string {
  const own = words(name).filter((word) => !GENERIC_WORDS.has(word));
  const cityWords = new Set(words(city));
  const withoutCity = own.filter((word) => !cityWords.has(word));
  // "شهرک صنعتی مرودشت" in مرودشت is named after its city, so the city stays.
  return (withoutCity.length ? withoutCity : own).join('') || compact(name);
}

function oneEditApart(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let start = 0;
  while (start < a.length && a[start] === b[start]) start += 1;
  let end = 0;
  while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end += 1;
  return Math.max(a.length, b.length) - start - end <= 1;
}

function similarNames(a: string, b: string): boolean {
  if (a === b) return true;
  // "سروستان ۱" and "سروستان ۲" are two different parks.
  const digits = (value: string) => value.replace(/\D/g, '');
  if (digits(a) !== digits(b)) return false;
  return Math.min(a.length, b.length) >= MIN_TYPO_LENGTH && oneEditApart(a, b);
}

/**
 * The park already registered that `candidate` would repeat, if any: a same or near-same name in the
 * same province, or the same address in the same city. A city may well have several parks.
 */
export function findDuplicatePark<T extends ParkPlace>(candidate: ParkPlace, parks: T[]): { park: T; reason: 'name' | 'address' } | null {
  const province = compact(candidate.province);
  const city = compact(candidate.city);
  const address = compact(candidate.address);
  for (const park of parks) {
    if (compact(park.province) !== province) continue;
    const sameCity = compact(park.city) === city;
    // Across cities only an exact name clashes; a near one is usually another place.
    const own = nameKey(candidate.name, candidate.city);
    const other = nameKey(park.name, park.city);
    if (sameCity ? similarNames(own, other) : compact(candidate.name) === compact(park.name)) return { park, reason: 'name' };
    if (sameCity && address.length >= MIN_ADDRESS_LENGTH && address !== city && compact(park.address) === address) return { park, reason: 'address' };
  }
  return null;
}
