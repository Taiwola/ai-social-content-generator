import { Test, TestingModule } from '@nestjs/testing';
import { ACCESS_TOKEN_STORAGE } from '../../services/jsonStorageService/access-token-storage.interface';
import { AUTHORIZATION_CODE_STORAGE } from '../../services/jsonStorageService/authorization-code-storage.interface';
import { PENDING_AUTHORIZATION_STORAGE } from '../../services/jsonStorageService/pending-authorization-storage.interface';
import { OAuthClientService } from '../oauth-client/oauth-client.service';
import { AuthService } from './auth.service';
import { PendingAuthorization } from './entities/pending-authorization.entity';

describe('AuthService decideConsent', () => {
  let service: AuthService;
  let module: TestingModule;
  let pendingRecord: PendingAuthorization | null;
  let updatePendingAuthorization: jest.Mock;
  let authorizationCodes: unknown[];
  let updateAuthorizationCodes: jest.Mock;

  beforeEach(async () => {
    pendingRecord = createPendingAuthorization();
    authorizationCodes = [];
    updatePendingAuthorization = jest.fn(
      async (
        id: string,
        userId: string,
        update: (record: PendingAuthorization) => unknown,
      ) => {
        if (
          !pendingRecord ||
          pendingRecord.id !== id ||
          pendingRecord.user_id !== userId
        ) {
          return null;
        }

        return update(pendingRecord);
      },
    );
    updateAuthorizationCodes = jest.fn(
      async (update: (records: unknown[]) => unknown) =>
        update(authorizationCodes),
    );

    module = await Test.createTestingModule({
      providers: [
        {
          provide: AUTHORIZATION_CODE_STORAGE,
          useValue: { updateAuthorizationCodes },
        },
        {
          provide: ACCESS_TOKEN_STORAGE,
          useValue: { updateAccessTokens: jest.fn() },
        },
        {
          provide: PENDING_AUTHORIZATION_STORAGE,
          useValue: { updateByIdAndUserId: updatePendingAuthorization },
        },
        {
          provide: OAuthClientService,
          useValue: {},
        },
        AuthService,
      ],
    }).compile();

    service = module.get(AuthService);
  });

  afterEach(async () => {
    await module.close();
  });

  it('updates once and creates a code from the updated record when approved', async () => {
    const result = await service.decideConsent(
      'pending-123',
      'user-123',
      'approve',
    );

    expect(updatePendingAuthorization).toHaveBeenCalledTimes(1);
    expect(pendingRecord).toMatchObject({
      status: 'approved',
      decided_at: expect.any(String),
    });
    expect(result.code).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(authorizationCodes).toHaveLength(1);
    expect(authorizationCodes[0]).toMatchObject({
      client_id: 'client-123',
      user_id: 'user-123',
      code_challenge: 'A'.repeat(43),
    });
  });

  it('updates once and handles denial without creating a code', async () => {
    await expect(
      service.decideConsent('pending-123', 'user-123', 'deny'),
    ).resolves.toEqual({
      decision: 'denied',
      redirect_uri: 'https://client.example/callback',
      state: 'request-state',
    });

    expect(updatePendingAuthorization).toHaveBeenCalledTimes(1);
    expect(pendingRecord).toMatchObject({
      status: 'denied',
      decided_at: expect.any(String),
    });
    expect(updateAuthorizationCodes).not.toHaveBeenCalled();
  });

  it('rejects when storage finds no record for the ID and user', async () => {
    pendingRecord = null;

    await expect(
      service.decideConsent('pending-123', 'different-user', 'approve'),
    ).rejects.toThrow('Pending authorization not found');

    expect(updatePendingAuthorization).toHaveBeenCalledTimes(1);
    expect(updateAuthorizationCodes).not.toHaveBeenCalled();
  });

  it('rejects records already decided or expired inside the update callback', async () => {
    pendingRecord = createPendingAuthorization({ status: 'denied' });

    await expect(
      service.decideConsent('pending-123', 'user-123', 'approve'),
    ).rejects.toThrow('already been decided');

    pendingRecord = createPendingAuthorization({
      expires_at: new Date(Date.now() - 1000).toISOString(),
    });

    await expect(
      service.decideConsent('pending-123', 'user-123', 'approve'),
    ).rejects.toThrow('has expired');

    expect(updatePendingAuthorization).toHaveBeenCalledTimes(2);
  });
});

function createPendingAuthorization(
  overrides: Partial<PendingAuthorization> = {},
): PendingAuthorization {
  return {
    id: 'pending-123',
    user_id: 'user-123',
    client_id: 'client-123',
    redirect_uri: 'https://client.example/callback',
    scope: ['read'],
    state: 'request-state',
    code_challenge: 'A'.repeat(43),
    code_challenge_method: 'S256',
    created_at: new Date().toISOString(),
    expires_at: new Date(Date.now() + 60_000).toISOString(),
    status: 'pending',
    decided_at: null,
    ...overrides,
  };
}
