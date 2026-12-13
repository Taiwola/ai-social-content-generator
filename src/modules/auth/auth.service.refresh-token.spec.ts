import { Test, TestingModule } from '@nestjs/testing';
import { createHash } from 'node:crypto';
import { ACCESS_TOKEN_STORAGE } from '../../services/jsonStorageService/access-token-storage.interface';
import { AUTHORIZATION_CODE_STORAGE } from '../../services/jsonStorageService/authorization-code-storage.interface';
import { PENDING_AUTHORIZATION_STORAGE } from '../../services/jsonStorageService/pending-authorization-storage.interface';
import { REFRESH_TOKEN_STORAGE } from '../../services/jsonStorageService/refresh-token-storage.interface';
import { OAuthClientService } from '../oauth-client/oauth-client.service';
import { AuthService } from './auth.service';
import type { RefreshToken } from './entities/refresh-token.entity';

describe('AuthService refreshToken', () => {
  let service: AuthService;
  let module: TestingModule;
  let records: RefreshToken[];
  let updateRefreshTokens: jest.Mock;

  beforeEach(async () => {
    records = [];
    updateRefreshTokens = jest.fn(
      async (update: (tokens: RefreshToken[]) => unknown) => update(records),
    );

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
          useValue: {},
        },
        {
          provide: REFRESH_TOKEN_STORAGE,
          useValue: { updateRefreshTokens },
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

  it('creates and persists a hashed refresh token with the requested identity and scopes', async () => {
    const clientId = 'client-123';
    const userId = 'user-123';
    const scopes = ['read', 'profile'];
    const startedAt = Date.now();

    const result = await service.refreshToken(clientId, userId, scopes);

    expect(result.refresh_token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(Date.parse(result.expires_at)).toBeGreaterThanOrEqual(
      startedAt + 30 * 24 * 60 * 60 * 1000,
    );
    expect(Date.parse(result.expires_at)).toBeLessThanOrEqual(
      Date.now() + 30 * 24 * 60 * 60 * 1000,
    );
    expect(updateRefreshTokens).toHaveBeenCalledTimes(1);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      id: expect.any(String),
      family_id: expect.any(String),
      token_hash: createHash('sha256')
        .update(result.refresh_token)
        .digest('hex'),
      client_id: clientId,
      user_id: userId,
      scope: scopes,
      created_at: expect.any(String),
      expires_at: result.expires_at,
      revoked_at: null,
      replaced_by: null,
    });
    expect(records[0].token_hash).not.toBe(result.refresh_token);
    expect(Date.parse(records[0].created_at)).not.toBeNaN();
  });
});
