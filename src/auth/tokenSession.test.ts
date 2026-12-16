import { describe, expect, it } from 'vitest';
import { TokenSession } from './tokenSession.ts';

const TOKEN = 'github_pat_TEST_not_a_real_token';

const authorization = (session: TokenSession) => {
  const headers = new Headers();
  session.authorize(headers);
  return headers.get('Authorization');
};

describe('TokenSession', () => {
  it('accepts a fine-grained token and uses it only as a request header', () => {
    const session = new TokenSession();
    expect(session.open(`  ${TOKEN}\n`)).toBeNull();
    expect(authorization(session)).toBe(`Bearer ${TOKEN}`);
  });

  it.each([
    ['', 'empty'],
    ['   ', 'empty'],
    ['ghp_abcdefghijklmnopqrstuvwxyz0123456789', 'classic'],
    ['gho_abcdefghijklmnopqrstuvwxyz0123456789', 'classic'],
    ['github_pat_', 'malformed'],
    ['github_pat_abc def', 'malformed'],
    ['github_pat_abcd\r\nX-Injected: 1', 'malformed'],
    ['a password', 'malformed'],
  ])('rejects %j as %s', (input, problem) => {
    const session = new TokenSession();
    expect(session.open(input)).toBe(problem);
    expect(() => authorization(session)).toThrow();
  });

  it('forgets the token when closed or when a new attempt fails', () => {
    const session = new TokenSession();
    session.open(TOKEN);
    session.close();
    expect(() => authorization(session)).toThrow();

    session.open(TOKEN);
    session.open('invalid');
    expect(() => authorization(session)).toThrow();
  });

  it('does not reveal the token when inspected or serialized', () => {
    const session = new TokenSession();
    session.open(TOKEN);
    expect(JSON.stringify(session)).toBe('{}');
    expect(Object.values(session)).toEqual([]);
    expect(String(session)).not.toContain(TOKEN);
  });
});
