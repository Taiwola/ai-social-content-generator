import { GoogleAccountStorage } from './google-account.storage';
import type { GoogleAccount } from './entities/google.entity';
import { ConflictException } from '@nestjs/common';

jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
}));


jest.mock('typeorm', () => ({
  Entity: () => (target: Function) => target,
  PrimaryColumn: () => () => undefined,
  Column: () => () => undefined,
  QueryFailedError: class QueryFailedError extends Error {
    driverError: { code: string };

    constructor(driverError: { code: string }) {
      super('Database query failed');
      this.driverError = driverError;
    }
  },
}));



describe('GoogleAccountStorage', () => {
  let storage: GoogleAccountStorage;
  let accounts: Map<string, GoogleAccount>;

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
    accounts = new Map();
    const repository = {
      findOne: async ({ where }: { where: Partial<GoogleAccount> }) => {
        if (where.userId !== undefined) {
          return accounts.get(where.userId) ?? null;
        }

        return (
          [...accounts.values()].find(
            (account) => account.googleAccountId === where.googleAccountId,
          ) ?? null
        );
      },
      save: async (account: GoogleAccount) => {
        accounts.set(account.userId, account);
        return account;
      },
      delete: async ({ userId }: { userId: string }) => ({
        affected: accounts.delete(userId) ? 1 : 0,
      }),
    };

    storage = new GoogleAccountStorage(
      repository as ConstructorParameters<typeof GoogleAccountStorage>[0],
    );
  });

  it('should save a Google account', async () => {
    const account: GoogleAccount = {
      userId: 'user-1',
      googleAccountId: 'google-123',
      email: 'user@example.com',
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
      expiresAt: new Date(),
      scopes: ['openid', 'email', 'profile'],
    };

    const result = await storage.save(account);

    expect(result).toEqual(account);
    expect(await storage.findByUserId('user-1')).toEqual(account);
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

    await storage.save(account);

    const updatedAccount = {
      ...account,
      accessToken: 'updated-access-token',
      refreshToken: 'original-refresh-token',
    };

    const result = await storage.save(updatedAccount);

    expect(result.accessToken).toBe('updated-access-token');
    expect(result.refreshToken).toBe('original-refresh-token');
    expect((await storage.findByUserId('user-1'))?.refreshToken).toBe(
      'original-refresh-token',
    );
    expect(await storage.findByUserId('user-1')).toEqual(updatedAccount);
  });

  it('should reject linking a Google account to another user', async () => {
    const account: GoogleAccount = {
      userId: 'user-1',
      googleAccountId: 'google-123',
      email: 'user@example.com',
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
      expiresAt: new Date(),
      scopes: ['openid', 'email', 'profile'],
    };

    await storage.save(account);

    const duplicateAccount = {
      ...account,
      userId: 'user-2',
    };

    await expect(storage.save(duplicateAccount))
      .rejects.toBeInstanceOf(ConflictException);

    await expect(storage.save(duplicateAccount))
      .rejects.toMatchObject({
        status: 409,
      });
  });

  it('should reject linking a different Google account to the same user', async () => {
    const account: GoogleAccount = {
      userId: 'user-1',
      googleAccountId: 'google-123',
      email: 'user@example.com',
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
      expiresAt: new Date(),
      scopes: ['openid', 'email', 'profile'],
    };

    await storage.save(account);

    const anotherAccount = {
      ...account,
      googleAccountId: 'google-456',
    };

    await expect(storage.save(anotherAccount))
      .rejects.toBeInstanceOf(ConflictException);

    await expect(storage.save(anotherAccount))
      .rejects.toMatchObject({
        status: 409,
      });
  });


  it('should reject concurrent attempts to link the same Google account to different users', async () => {
    const { QueryFailedError } = jest.requireMock('typeorm');

    let saveAttempts = 0;

    const repository = {
      findOne: jest.fn().mockResolvedValue(null),
      save: jest.fn(async (account: GoogleAccount) => {
        saveAttempts++;

        if (saveAttempts === 2) {
          throw new QueryFailedError({ code: '23505' });
        }

        return account;
      }),
      delete: jest.fn(),
    };

    const concurrentStorage = new GoogleAccountStorage(
      repository as unknown as ConstructorParameters<typeof GoogleAccountStorage>[0],
    );

    const results = await Promise.allSettled([
      concurrentStorage.save(createAccount('user-1')),
      concurrentStorage.save(createAccount('user-2')),
    ]);

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);

    const rejectedResult = results.find(
      (result) => result.status === 'rejected',
    );

    expect(rejectedResult).toMatchObject({
      reason: {
        status: 409,
        message: 'This Google account or user is already linked',
      },
    });

    expect(repository.save).toHaveBeenCalledTimes(2);
  });
});
