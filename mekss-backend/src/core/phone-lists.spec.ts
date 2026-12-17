import { mobilesOf, normalizePhoneList, replacePrimary, withFactoryPhoneColumns } from './phone-lists';

describe('phone lists', () => {
  it('normalizes a submitted list: Persian digits, blanks and repeats', () => {
    expect(normalizePhoneList({ value: ['۰۹۱۲۱۲۳۴۵۶۷', '', ' 09121234567 ', '02112345678'] })).toEqual(['09121234567', '02112345678']);
    expect(normalizePhoneList({ value: 'not-a-list' })).toBe('not-a-list');
  });

  it('keeps only Iranian mobiles for SMS', () => {
    expect(mobilesOf('02112345678', ['09121234567', '09121234567', '0912'], null)).toEqual(['09121234567']);
  });

  it('replaces only the first number when the old single field changes', () => {
    expect(replacePrimary(['021111', '09122222222'], '021111', '021999')).toEqual(['021999', '09122222222']);
    expect(replacePrimary([], 'x', '021999')).toEqual(['021999']);
  });

  it('fills the single factory columns from the lists, and the lists from them on create', () => {
    expect(withFactoryPhoneColumns({ phoneNumbers: ['09121111111', '09122222222', '09123333333'], landlines: [] }, 'update'))
      .toMatchObject({ phoneNumber: '09121111111', phoneNumber2: '09122222222', landline: null });
    expect(withFactoryPhoneColumns({ phoneNumber: '09121111111', phoneNumber2: '09122222222', landline: '021' }, 'create'))
      .toMatchObject({ phoneNumbers: ['09121111111', '09122222222'], landlines: ['021'] });
    expect(withFactoryPhoneColumns({ phoneNumber: '09121111111' }, 'update')).toEqual({ phoneNumber: '09121111111' });
  });
});
