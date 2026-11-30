import { describe, expect, it } from 'vitest';
import { canAccessGuidePdf, extractBearerToken, guideIdFromPath, isGuidePdfId } from './guide-pdf.js';

describe('extractBearerToken', () => {
  it('accepts a Firebase bearer token and rejects malformed headers', () => {
    expect(extractBearerToken('Bearer valid-token_123')).toBe('valid-token_123');
    expect(extractBearerToken('Basic valid-token_123')).toBeNull();
    expect(extractBearerToken(undefined)).toBeNull();
  });
});

describe('guideIdFromPath', () => {
  it('extracts only the expected download route', () => {
    expect(guideIdFromPath('/api/guides/M2-34/pdf')).toBe('M2-34');
    expect(guideIdFromPath('/api/guides/M1-I2/pdf')).toBe('M1-I2');
    expect(guideIdFromPath('/api/guides/M2-34')).toBeNull();
  });
});

describe('isGuidePdfId', () => {
  it('accepts regular and integrative M1/M2 guide IDs only', () => {
    expect(isGuidePdfId('M1-01')).toBe(true);
    expect(isGuidePdfId('M2-34')).toBe(true);
    expect(isGuidePdfId('M1-I4')).toBe(true);
    expect(isGuidePdfId('M2-I1')).toBe(true);
    expect(isGuidePdfId('../M2-01')).toBe(false);
    expect(isGuidePdfId('M2-35')).toBe(false);
  });
});

describe('canAccessGuidePdf', () => {
  it('keeps legacy profiles working until access is configured', () => {
    expect(canAccessGuidePdf({ role: 'student' }, 'M2-34')).toBe(true);
  });

  it('requires an explicit assignment and enforces the selected plan', () => {
    const profile = { role: 'student', guidePlan: 'M1', enabledGuideIds: ['M1-02', 'M2-01'] };
    expect(canAccessGuidePdf(profile, 'M1-02')).toBe(true);
    expect(canAccessGuidePdf(profile, 'M1-01')).toBe(false);
    expect(canAccessGuidePdf(profile, 'M2-01')).toBe(false);
  });

  it('allows teachers to download any valid guide', () => {
    expect(canAccessGuidePdf({ role: 'teacher', guidePlan: 'M1', enabledGuideIds: [] }, 'M2-I4')).toBe(true);
  });
});
