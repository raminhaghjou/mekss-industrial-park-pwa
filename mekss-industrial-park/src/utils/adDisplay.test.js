import { describe, expect, it } from 'vitest';
import { adAge, adPlace, adPrice } from './adDisplay';

describe('ad display', () => {
  it('does not repeat a city that is also the province', () => {
    expect(adPlace({ city: 'تهران', province: 'تهران' })).toBe('تهران');
  });

  it('shows a price only when one was given', () => {
    expect(adPrice({ price: null })).toBeNull();
    expect(adPrice({ price: '2500000' })).toContain('ریال');
  });

  it('describes recent dates in words', () => {
    const now = Date.parse('2027-01-10T12:00:00Z');
    expect(adAge('2027-01-10T08:00:00Z', now)).toBe('امروز');
    expect(adAge('2027-01-09T08:00:00Z', now)).toBe('دیروز');
    expect(adAge('bad', now)).toBe('');
  });
});
