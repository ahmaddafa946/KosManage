import { describe, expect, it } from 'vitest';
import { shouldApplyProfileResult } from './profile-request';

describe('shouldApplyProfileResult', () => {
  it('accepts the latest result for the currently active account', () => {
    expect(shouldApplyProfileResult(3, 3, 'user-b', 'user-b')).toBe(true);
  });

  it('rejects a late profile result from a previous account', () => {
    expect(shouldApplyProfileResult(1, 2, 'user-a', 'user-b')).toBe(false);
  });

  it('rejects a result when the active account has signed out', () => {
    expect(shouldApplyProfileResult(4, 4, 'user-a', null)).toBe(false);
  });
});
