import { findDuplicatePark } from './park-duplicates';

const park = (name: string, city = 'زرقان', address = '-', province = 'فارس') => ({ name, city, address, province });
const existing = [park('شهرک صنعتی آب باریک'), park('شهرک صنعتی سروستان ۱', 'سروستان'), park('شهرک صنعتی انجیره', 'مرودشت', 'کیلومتر ۵ جاده سیدان')];
const reason = (candidate: ReturnType<typeof park>) => findDuplicatePark(candidate, existing)?.reason ?? null;

describe('findDuplicatePark', () => {
  it('sees through spelling, spacing, generic words and the city in the name', () => {
    expect(reason(park('شهرك صنعتي اب‌باريك'))).toBe('name');
    expect(reason(park('ناحیه صنعتی آب باریک زرقان'))).toBe('name');
    expect(reason(park('شهرک صنعتی آب باریکک'))).toBe('name');
    expect(reason(park('انجیره مرودشت', 'مرودشت'))).toBe('name');
  });

  it('rejects the same name elsewhere in the province', () => {
    expect(reason(park('شهرک صنعتی آب باریک', 'شیراز'))).toBe('name');
  });

  it('rejects a second park at the same address', () => {
    expect(reason(park('شهرک صنعتی نو', 'مرودشت', 'کیلومتر 5، جاده سیدان'))).toBe('address');
  });

  it('keeps really different parks apart', () => {
    expect(reason(park('شهرک صنعتی سروستان ۲', 'سروستان'))).toBeNull();
    expect(reason(park('شهرک صنعتی فتح آباد', 'مرودشت'))).toBeNull();
    expect(reason(park('شهرک صنعتی آب باریک', 'زرقان', '-', 'تهران'))).toBeNull();
    expect(reason(park('شهرک صنعتی جدید'))).toBeNull();
  });
});
