import { describe, expect, it } from 'vitest';
import { addressFor, numberIn, readAddress } from './view-link';

describe('addressFor', () => {
  it('gives back what was put in, with commas readable', () => {
    const address = addressFor({ tab: 'store', year: '1977', floor: null, camera: '-72,48,88,0,7,0' });
    expect(address).toBe('?tab=store&year=1977&camera=-72,48,88,0,7,0');
    expect(readAddress(address).get('camera')).toBe('-72,48,88,0,7,0');
  });
  it('is empty when everything is at its usual setting', () => expect(addressFor({ tab: null, level: null })).toBe(''));
});

describe('numberIn', () => {
  it.each([['?level=3', 3], ['?level=', null], ['', null], ['?level=9', null], ['?level=abc', null]])('reads %s as %s', (address, value) => {
    expect(numberIn(readAddress(address), 'level', 1, 6)).toBe(value);
  });
});
