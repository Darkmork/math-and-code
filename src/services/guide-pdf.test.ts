import { describe, expect, it } from 'vitest';
import { guidePdfPath } from './guide-pdf';

describe('guidePdfPath', () => {
  it('encodes the guide ID in the authenticated download route', () => {
    expect(guidePdfPath('M2-I4')).toBe('/api/guides/M2-I4/pdf');
  });
});
