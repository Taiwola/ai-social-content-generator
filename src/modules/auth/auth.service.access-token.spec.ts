import { Test, TestingModule } from '@nestjs/testing';
import { createHash } from 'node:crypto';
import { ACCESS_TOKEN_STORAGE } from '../../services/jsonStorageService/access-token-storage.interface';
import { AUTHORIZATION_CODE_STORAGE } from '../../services/jsonStorageService/authorization-code-storage.interface';
import { PENDING_AUTHORIZATION_STORAGE } from '../../services/jsonStorageService/pending-authorization-storage.interface';
import { OAuthClientService } from '../oauth-client/oauth-client.service';
import { AuthService } from './auth.service';
import { AccessToken } from './entities/token.entity';

describe('AuthService access-token validation', () => {
  let service: AuthService;
  let module: TestingModule;
  let findAccessTokenByHash: jest.Mock;
  let updateAccessTokens: jest.Mock;

  const accessToken: AccessToken = {
    id: 'token-123',
    token_hash: createHash('sha256').update('bearer-token').digest('hex'),
    client_id: 'client-123',
    user_id: 'user-123',
    scope: ['read'],
    issued_at: new Date().toISOString(),
    expires_at: new Date(Date.now() + 60_000).toISOString(),
    revoked_at: null,
  };

  beforeEach(async () => {
    findAccessTokenByHash = jest.fn().mockResolvedValue(accessToken);
    updateAccessTokens = jest.fn();

    module = await Test.createTestingModule({
      providers: [
        {
          provide: AUTHORIZATION_CODE_STORAGE,
          useValue: { updateAuthorizationCodes: jest.fn() },
        },
        {
          provide: ACCESS_TOKEN_STORAGE,
          useValue: { findAccessTokenByHash, updateAccessTokens },
        },
        {
          provide: PENDING_AUTHORIZATION_STORAGE,
          useValue: {},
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

  it('validates a token using a read-only hash lookup', async () => {
    await expect(service.validateAccessToken('bearer-token')).resolves.toEqual({
      client_id: 'client-123',
      user_id: 'user-123',
      scope: ['read'],
    });

    expect(findAccessTokenByHash).toHaveBeenCalledWith(accessToken.token_hash);
    expect(updateAccessTokens).not.toHaveBeenCalled();
  });

  it.each(['', '   '])('rejects empty token input before lookup', async (token) => {
    await expect(service.validateAccessToken(token)).rejects.toThrow(
      'Access token is invalid, expired, or revoked',
    );

    expect(findAccessTokenByHash).not.toHaveBeenCalled();
  });

  it.each([
    ['missing', null],
    ['revoked', { ...accessToken, revoked_at: new Date().toISOString() }],
    ['expired', { ...accessToken, expires_at: new Date(Date.now() - 1000).toISOString() }],
  ])('rejects %s access tokens', async (_label, token) => {
    findAccessTokenByHash.mockResolvedValueOnce(token);

    await expect(
      service.validateAccessToken('bearer-token'),
    ).rejects.toThrow('Access token is invalid, expired, or revoked');

    expect(updateAccessTokens).not.toHaveBeenCalled();
  });
});
