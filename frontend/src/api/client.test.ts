import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearStoredToken, getStoredToken, isPersistentSession, storeToken } from './client';

const TOKEN_KEY = 'paperlesslink.session.v1';

function makeStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() {
      return values.size;
    },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => Array.from(values.keys())[index] ?? null,
    removeItem: (key) => {
      values.delete(key);
    },
    setItem: (key, value) => {
      values.set(key, value);
    },
  } as Storage;
}

const local = makeStorage();
const session = makeStorage();

beforeEach(() => {
  local.clear();
  session.clear();
  vi.stubGlobal('window', { localStorage: local, sessionStorage: session });
});

afterEach(() => {
  clearStoredToken();
  vi.unstubAllGlobals();
});

describe('session token persistence', () => {
  it('stores a remembered session in localStorage only', () => {
    storeToken('remembered-token', true);

    expect(local.getItem(TOKEN_KEY)).toBe('remembered-token');
    expect(session.getItem(TOKEN_KEY)).toBeNull();
    expect(getStoredToken()).toBe('remembered-token');
    expect(isPersistentSession()).toBe(true);
  });

  it('stores a tab-only session in sessionStorage only', () => {
    storeToken('tab-token', false);

    expect(local.getItem(TOKEN_KEY)).toBeNull();
    expect(session.getItem(TOKEN_KEY)).toBe('tab-token');
    expect(getStoredToken()).toBe('tab-token');
    expect(isPersistentSession()).toBe(false);
  });

  it('clears both storage areas on sign out', () => {
    storeToken('remembered-token', true);
    storeToken('tab-token', false);
    clearStoredToken();

    expect(local.getItem(TOKEN_KEY)).toBeNull();
    expect(session.getItem(TOKEN_KEY)).toBeNull();
    expect(getStoredToken()).toBeNull();
  });

  it('keeps the token in memory when browser storage is unavailable', () => {
    vi.stubGlobal('window', undefined);
    storeToken('memory-token', false);

    expect(getStoredToken()).toBe('memory-token');
  });
});
