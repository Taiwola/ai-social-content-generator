import { Test, TestingModule } from '@nestjs/testing';
import { createHash } from 'node:crypto';
import { ACCESS_TOKEN_STORAGE } from '../../services/jsonStorageService/access-token-storage.interface';
import { AUTHORIZATION_CODE_STORAGE } from '../../services/jsonStorageService/authorization-code-storage.interface';
import { PENDING_AUTHORIZATION_STORAGE } from '../../services/jsonStorageService/pending-authorization-storage.interface';
import { OAuthClientService } from '../oauth-client/oauth-client.service';
import { AuthService } from './auth.service';
import { AuthorizationCode } from './entities/auth.entity';
import { OAuthClient } from '../oauth-client/entities/oauth-client.entity';

describe('AuthService token exchange', () => {
  let service: AuthService;
  let module: TestingModule;
  let authorizationCodes: AuthorizationCode[];
  let updateAuthorizationCodes: jest.Mock;
  let findClient: jest.Mock;

  const publicClient: OAuthClient = {
    client_id: 'client-123',
    client_name: 'Example',
    client_type: 'public',
    redirect_uris: ['https://client.example/callback'],
    allowed_scopes: ['read'],
    is_active: true,
  };

  beforeEach(async () => {
    authorizationCodes = [];
    updateAuthorizationCodes = jest.fn(
      async (update: (records: AuthorizationCode[]) => unknown) =>
        update(authorizationCodes),
    );
    findClient = jest.fn().mockResolvedValue(publicClient);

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
          useValue: {},
        },
        {
          provide: OAuthClientService,
          useValue: {
            findOne: findClient,
            validateRedirectUri: jest.fn().mockResolvedValue(true),
            validateScopes: jest.fn().mockResolvedValue(true),
          },
        },
        AuthService,
      ],
    }).compile();

    service = module.get(AuthService);
  });

  afterEach(async () => {
    await module.close();
  });

  it('redeems a public client authorization code using the authorization_code grant and PKCE', async () => {
    const verifier = 'v'.repeat(43);
    const code = 'C'.repeat(43);
    authorizationCodes.push(createAuthorizationCode(code, verifier));

    await expect(
      service.redeemAuthorizationCode(
        code,
        verifier,
        publicClient.client_id,
        publicClient.redirect_uris[0],
        'authorization_code',
      ),
    ).resolves.toMatchObject({
      client_id: publicClient.client_id,
      used_at: expect.any(String),
    });

    expect(findClient).toHaveBeenCalledWith({
      client_id: publicClient.client_id,
    });
  });

  it('rejects unsupported grant types before looking up or consuming a code', async () => {
    await expect(
      service.redeemAuthorizationCode(
        'C'.repeat(43),
        'v'.repeat(43),
        publicClient.client_id,
        publicClient.redirect_uris[0],
        'client_credentials',
      ),
    ).rejects.toThrow('Unsupported grant_type');

    expect(findClient).not.toHaveBeenCalled();
    expect(updateAuthorizationCodes).not.toHaveBeenCalled();
  });

  it.each([
    ['unknown', null, 'Invalid or inactive client'],
    ['inactive', { ...publicClient, is_active: false }, 'Invalid or inactive client'],
    [
      'confidential',
      { ...publicClient, client_type: 'confidential' },
      'Confidential clients are not supported',
    ],
  ])('rejects %s clients before consuming an authorization code', async (_label, client, message) => {
    findClient.mockResolvedValueOnce(client);

    await expect(
      service.redeemAuthorizationCode(
        'C'.repeat(43),
        'v'.repeat(43),
        publicClient.client_id,
        publicClient.redirect_uris[0],
        'authorization_code',
      ),
    ).rejects.toThrow(message);

    expect(updateAuthorizationCodes).not.toHaveBeenCalled();
  });

  it('does not allow confidential clients to start the PKCE authorization flow', async () => {
    findClient.mockResolvedValueOnce({
      ...publicClient,
      client_type: 'confidential',
    });

    await expect(
      service.validateAuthorizationRequest({
        response_type: 'code',
        client_id: publicClient.client_id,
        redirect_uri: publicClient.redirect_uris[0],
        scope: 'read',
        state: 'request-state',
        code_challenge: 'A'.repeat(43),
        code_challenge_method: 'S256',
      }),
    ).rejects.toThrow('Only public clients are supported');
  });
});

function createAuthorizationCode(
  code: string,
  verifier: string,
): AuthorizationCode {
  return {
    id: 'authorization-123',
    code_hash: createHash('sha256').update(code).digest('hex'),
    client_id: 'client-123',
    user_id: 'user-123',
    redirect_uri: 'https://client.example/callback',
    scope: ['read'],
    code_challenge: createHash('sha256')
      .update(verifier)
      .digest('base64url'),
    code_challenge_method: 'S256',
    expires_at: new Date(Date.now() + 60_000).toISOString(),
    used_at: null,
  };
}
