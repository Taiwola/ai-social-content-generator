import { GoogleAccountStorage } from './google-account.storage';
import { GoogleAccount } from './entities/google.entity';

describe('GoogleAccountStorage', () => {
  let storage: GoogleAccountStorage;

  const createAccount = (userId: string): GoogleAccount => ({
    userId,
    googleAccountId: 'google-123',
    email: `${userId}@example.com`,
    accessToken: 'access-token',
    refreshToken: null,
    expiresAt: null,
    scopes: [],
  });

  beforeEach(() => {
    return storage = new GoogleAccountStorage(new Map() as any);
  });

  it('should save a Google account', () => {
    const account: GoogleAccount = {
      userId: 'user-1',
      googleAccountId: 'google-123',
      email: 'user@example.com',
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
      expiresAt: new Date(),
      scopes: ['openid', 'email', 'profile'],
    };

    const result = storage.save(account);

    expect(result).toEqual(account);
    expect(storage.findByUserId('user-1')).toEqual(account);
  });

  it('should allow the same Google account to be linked again to the same user', async () => {
    const account: GoogleAccount = {
      userId: 'user-1',
      googleAccountId: 'google-123',
      email: 'user@example.com',
      accessToken: 'new-access-token',
      refreshToken: 'original-refresh-token',
      expiresAt: new Date(),
      scopes: ['openid', 'email', 'profile'],
    };

    storage.save(account);

    const updatedAccount = {
      ...account,
      accessToken: 'updated-access-token',
      refreshToken: 'original-refresh-token',
    };

    const result = storage.save(updatedAccount);

    expect((await result).accessToken).toBe('updated-access-token');
    expect((await result).refreshToken).toBe('original-refresh-token');
    expect((await storage.findByUserId('user-1'))?.refreshToken).toBe(
      'original-refresh-token',
    );
    expect(storage.findByUserId('user-1')).toEqual(updatedAccount);
  });

  it('should reject linking a Google account to another user', () => {
    const account: GoogleAccount = {
      userId: 'user-1',
      googleAccountId: 'google-123',
      email: 'user@example.com',
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
      expiresAt: new Date(),
      scopes: ['openid', 'email', 'profile'],
    };

    storage.save(account);

    const duplicateAccount = {
      ...account,
      userId: 'user-2',
    };

    expect(() => storage.save(duplicateAccount)).toThrow(
      'This Google account is already linked to another user',
    );
  });

  it('should reject linking a different Google account to the same user', () => {
  const account: GoogleAccount = {
    userId: 'user-1',
    googleAccountId: 'google-123',
    email: 'user@example.com',
    accessToken: 'access-token',
    refreshToken: 'refresh-token',
    expiresAt: new Date(),
    scopes: ['openid', 'email', 'profile'],
  };

  storage.save(account);

  const anotherAccount = {
    ...account,
    googleAccountId: 'google-456',
  };

  expect(() => storage.save(anotherAccount)).toThrow(
    'This user already has a linked Google account',
  );
});

});
