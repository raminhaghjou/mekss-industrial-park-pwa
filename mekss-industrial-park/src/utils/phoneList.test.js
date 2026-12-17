import { describe, expect, it } from 'vitest';
import { allPhones, cleanPhoneList, phoneInputValue, phoneListProblem, phoneRows, splitPhones } from './phoneList';

describe('phone lists', () => {
  it('normalizes Persian digits, keeps a leading plus and caps the length', () => {
    expect(phoneInputValue('۰۹۱۲ ۱۲۳-۴۵۶۷')).toBe('09121234567');
    expect(phoneInputValue('+98 912 123 4567')).toBe('+989121234567');
    expect(phoneInputValue('1'.repeat(30))).toHaveLength(20);
  });

  it('drops blanks and duplicates, keeping the first number first', () => {
    expect(cleanPhoneList(['', '09121234567', ' ', '۰۹۱۲۱۲۳۴۵۶۷', '02112345678'])).toEqual(['09121234567', '02112345678']);
  });

  it('builds editable rows from the saved list or the old single fields', () => {
    expect(phoneRows(['021111111', '09122222222'], '000000')).toEqual(['021111111', '09122222222']);
    expect(phoneRows([], '09121111111', null, '09122222222')).toEqual(['09121111111', '09122222222']);
    expect(phoneRows(undefined)).toEqual(['']);
  });

  it('explains a missing or too short number in Persian', () => {
    expect(phoneListProblem([''], { required: true, label: 'شماره شهرک' })).toContain('حداقل یک شماره شهرک');
    expect(phoneListProblem(['09121234567', '123'])).toContain('حداقل');
    expect(phoneListProblem(['', ''])).toBe('');
  });

  it('merges every source for display and splits text fields', () => {
    expect(allPhones(['09121111111'], '09121111111', null, ['02133334444'])).toEqual(['09121111111', '02133334444']);
    expect(splitPhones('021-1111، 09121111111,  ;')).toEqual(['021-1111', '09121111111']);
  });
});
