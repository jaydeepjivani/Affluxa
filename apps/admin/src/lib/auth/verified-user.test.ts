import { describe, expect, it } from 'vitest';
import { userFromClaims } from './verified-user';

describe('userFromClaims', () => {
  it('reads the subject and email from a verified token', () => {
    expect(userFromClaims({ sub: 'user-1', email: 'a@example.com' })).toEqual({
      id: 'user-1',
      email: 'a@example.com',
    });
  });

  it('drops a token with no subject', () => {
    expect(userFromClaims(null)).toBeNull();
    expect(userFromClaims({ email: 'a@example.com' })).toBeNull();
    expect(userFromClaims({ sub: '' })).toBeNull();
  });

  it('keeps a missing email empty', () => {
    expect(userFromClaims({ sub: 'user-1', email: 12 })).toEqual({ id: 'user-1', email: null });
  });
});
