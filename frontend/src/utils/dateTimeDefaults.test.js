import { describe, it, expect } from 'vitest';
import {
  fromDatetimeLocalToIsoVn,
  nowDatetimeLocalVn,
  toDatetimeLocalVnWithDefault
} from './dateTimeDefaults.js';

describe('dateTimeDefaults', () => {
  it('returns YYYY-MM-DDTHH:mm in Vietnam timezone', () => {
    const sample = Date.parse('2026-12-24T01:30:00Z'); // 08:30 +07:00
    expect(nowDatetimeLocalVn(sample)).toBe('2026-12-24T08:30');
  });

  it('defaults empty values to current time when fallbackNow=true', () => {
    expect(toDatetimeLocalVnWithDefault('', true)).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
    expect(toDatetimeLocalVnWithDefault('', false)).toBe('');
  });

  it('appends current HH:mm when given a date-only string', () => {
    const converted = toDatetimeLocalVnWithDefault('2026-12-25', false);
    expect(converted).toMatch(/^2026-12-25T\d{2}:\d{2}$/);
    expect(fromDatetimeLocalToIsoVn('2026-12-25T09:15')).toBe('2026-12-25T09:15:00+07:00');
    expect(fromDatetimeLocalToIsoVn('')).toBeNull();
  });
});
