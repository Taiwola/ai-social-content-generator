import { Test, TestingModule } from '@nestjs/testing';
import { ACCESS_TOKEN_STORAGE } from '../../services/jsonStorageService/access-token-storage.interface';
import { AUTHORIZATION_CODE_STORAGE } from '../../services/jsonStorageService/authorization-code-storage.interface';
import { PENDING_AUTHORIZATION_STORAGE } from '../../services/jsonStorageService/pending-authorization-storage.interface';
import { OAuthClientService } from '../oauth-client/oauth-client.service';
import { AuthService } from './auth.service';
import { PendingAuthorization } from './entities/pending-authorization.entity';

describe('AuthService consent lookup', () => {
  let service: AuthService;
  let module: TestingModule;
  let pendingStorage: { findByIdAndUserId: jest.Mock };
  let oauthClientService: { findOne: jest.Mock };

  beforeEach(async () => {
    pendingStorage = {
      findByIdAndUserId: jest.fn().mockResolvedValue(createPendingAuthorization()),
    };
    oauthClientService = {
      findOne: jest.fn().mockResolvedValue({ client_name: 'Example Client' }),
    };

    module = await Test.createTestingModule({
      providers: [
        {
          provide: AUTHORIZATION_CODE_STORAGE,
          useValue: { updateAuthorizationCodes: jest.fn() },
        },
        {
          provide: ACCESS_TOKEN_STORAGE,
          useValue: { updateAccessTokens: jest.fn() },
        },
        {
          provide: PENDING_AUTHORIZATION_STORAGE,
          useValue: pendingStorage,
        },
        {
          provide: OAuthClientService,
          useValue: oauthClientService,
        },
        AuthService,
      ],
    }).compile();

    service = module.get(AuthService);
  });

  afterEach(async () => {
    await module.close();
  });

  it('loads consent details from the user-owned pending record', async () => {
    await expect(
      service.getPendingAuthorizationForConsent('pending-123', 'user-123'),
    ).resolves.toEqual({
      clientName: 'Example Client',
      scopes: ['read', 'profile'],
      pendingAuthorizationId: 'pending-123',
    });

    expect(pendingStorage.findByIdAndUserId).toHaveBeenCalledWith(
      'pending-123',
      'user-123',
    );
    expect(oauthClientService.findOne).toHaveBeenCalledWith({
      client_id: 'client-123',
    });
  });

  it('rejects when the pending record is not owned by the user', async () => {
    pendingStorage.findByIdAndUserId.mockResolvedValueOnce(null);

    await expect(
      service.getPendingAuthorizationForConsent('pending-123', 'other-user'),
    ).rejects.toThrow('Pending authorization not found');
    expect(oauthClientService.findOne).not.toHaveBeenCalled();
  });

  it('rejects expired pending authorization records', async () => {
    pendingStorage.findByIdAndUserId.mockResolvedValueOnce(
      createPendingAuthorization({
        expires_at: new Date(Date.now() - 1000).toISOString(),
      }),
    );

    await expect(
      service.getPendingAuthorizationForConsent('pending-123', 'user-123'),
    ).rejects.toThrow('Pending authorization has expired');
    expect(oauthClientService.findOne).not.toHaveBeenCalled();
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
    scope: ['read', 'profile'],
    state: 'request-state',
    code_challenge: 'A'.repeat(43),
    code_challenge_method: 'S256',
    created_at: new Date().toISOString(),
    expires_at: new Date(Date.now() + 60_000).toISOString(),
    ...overrides,
  };
}
