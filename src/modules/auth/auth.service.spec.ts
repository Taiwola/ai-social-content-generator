import { Test, TestingModule } from '@nestjs/testing';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { AuthService } from './auth.service';
import { AuthorizationCode } from './entities/auth.entity';
import type { AccessToken } from './entities/token.entity';
import type { PendingAuthorization } from './entities/pending-authorization.entity';
import type { RefreshToken } from './entities/refresh-token.entity';
import { ACCESS_TOKEN_STORAGE } from '../../services/jsonStorageService/access-token-storage.interface';
import { JsonStorageService } from '../../services/jsonStorageService/jsonStorage.service';
import { AUTHORIZATION_CODE_STORAGE } from '../../services/jsonStorageService/authorization-code-storage.interface';
import { PENDING_AUTHORIZATION_STORAGE } from '../../services/jsonStorageService/pending-authorization-storage.interface';
import { REFRESH_TOKEN_STORAGE } from '../../services/jsonStorageService/refresh-token-storage.interface';
import { OAuthClientService } from '../oauth-client/oauth-client.service';
import type { OAuthClient } from '../oauth-client/entities/oauth-client.entity';
import { UsersService } from '../users/users.service';
import { JwtService } from '@nestjs/jwt';

const authDependencies = [
  { provide: UsersService, useValue: {} },
  { provide: JwtService, useValue: { signAsync: jest.fn() } },
];

describe('AuthService', () => {
  let service: AuthService;
  let module: TestingModule;
  let temporaryDirectory: string;
  let storagePath: string;
  let refreshTokenRecords: RefreshToken[];
  let updateRefreshTokens: jest.Mock;

  beforeEach(async () => {
    temporaryDirectory = await mkdtemp(join(tmpdir(), 'auth-service-'));
    storagePath = join(temporaryDirectory, 'authorization-codes.json');
    refreshTokenRecords = [];
    updateRefreshTokens = jest.fn(
      async (update: (tokens: RefreshToken[]) => unknown) =>
        update(refreshTokenRecords),
    );

    module = await Test.createTestingModule({
      providers: [
        {
          provide: AUTHORIZATION_CODE_STORAGE,
          useFactory: () => new JsonStorageService(storagePath),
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
          useValue: {
            findOne: jest.fn().mockImplementation(({ client_id }) =>
              Promise.resolve({
                client_id,
                client_type: 'public',
                is_active: true,
              }),
            ),
          },
        },
        ...authDependencies,
        AuthService,
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  afterEach(async () => {
    await module.close();
    await rm(temporaryDirectory, { recursive: true, force: true });
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('stores concurrent authorization attempts separately and redeems each once', async () => {
    const verifiers = [
      service.generateCodeVerifier(),
      service.generateCodeVerifier(),
    ];
    const requests = verifiers.map((verifier, index) => ({
      id: `pending-${index}`,
      client_id: `client-${index}`,
      user_id: `user-${index}`,
      redirect_uri: `https://client-${index}.example/callback`,
      scope: ['read'],
      state: `state-${index}`,
      code_challenge: service.generateCodeChallenge(verifier),
      code_challenge_method: 'S256',
      created_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + 60_000).toISOString(),
      status: 'approved' as const,
      decided_at: new Date().toISOString(),
    }));

    const authorizations = await Promise.all(
      requests.map((request) => service.createAuthorizationCode(request)),
    );

    expect(authorizations[0].code).not.toBe(authorizations[1].code);

    const storedRecords = JSON.parse(
      await readFile(
        join(temporaryDirectory, 'authorization-codes.json'),
        'utf8',
      ),
    ) as AuthorizationCode[];
    expect(storedRecords).toHaveLength(2);
    expect(storedRecords.every((record) => record.used_at === null)).toBe(true);
    expect(storedRecords[0]).toEqual(
      expect.objectContaining({
        id: expect.any(String),
        code_hash: expect.stringMatching(/^[a-f0-9]{64}$/),
        client_id: 'client-0',
        user_id: 'user-0',
        code_challenge: requests[0].code_challenge,
        code_challenge_method: 'S256',
        expires_at: expect.any(String),
        used_at: null,
      }),
    );
    expect(storedRecords[0].code_hash).not.toBe(authorizations[0].code);

    await Promise.all(
      authorizations.map((authorization, index) =>
        service.redeemAuthorizationCode(
          authorization.code,
          verifiers[index],
          requests[index].client_id,
          requests[index].redirect_uri,
        ),
      ),
    );

    await expect(
      service.redeemAuthorizationCode(
        authorizations[0].code,
        verifiers[0],
        requests[0].client_id,
        requests[0].redirect_uri,
      ),
    ).rejects.toThrow('already used');
  });

  it('does not consume an authorization code when the verifier is wrong', async () => {
    const verifier = service.generateCodeVerifier();
    const authorization = await service.createAuthorizationCode({
      id: 'pending-123',
      client_id: 'client',
      user_id: 'user',
      redirect_uri: 'https://client.example/callback',
      scope: ['read'],
      state: 'request-state',
      code_challenge: service.generateCodeChallenge(verifier),
      code_challenge_method: 'S256',
      created_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + 60_000).toISOString(),
      status: 'approved',
      decided_at: new Date().toISOString(),
    });

    await expect(
      service.redeemAuthorizationCode(
        authorization.code,
        service.generateCodeVerifier(),
        'client',
        'https://client.example/callback',
      ),
    ).rejects.toThrow('Invalid code verifier');

    await expect(
      service.redeemAuthorizationCode(
        authorization.code,
        verifier,
        'client',
        'https://client.example/callback',
      ),
    ).resolves.toMatchObject({ client_id: 'client', user_id: 'user' });
  });

  it('rejects malformed authorization records in the JSON file', async () => {
    await writeFile(storagePath, JSON.stringify([{ id: 'invalid' }]), 'utf8');

    await expect(
      service.createAuthorizationCode({
        id: 'pending-invalid-storage',
        client_id: 'client',
        user_id: 'user',
        redirect_uri: 'https://client.example/callback',
        scope: ['read'],
        state: 'request-state',
        code_challenge: service.generateCodeChallenge(
          service.generateCodeVerifier(),
        ),
        code_challenge_method: 'S256',
        created_at: new Date().toISOString(),
        expires_at: new Date(Date.now() + 60_000).toISOString(),
        status: 'approved',
        decided_at: new Date().toISOString(),
      }),
    ).rejects.toThrow('invalid format');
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
    expect(refreshTokenRecords).toHaveLength(1);
    expect(refreshTokenRecords[0]).toMatchObject({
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
    expect(refreshTokenRecords[0].token_hash).not.toBe(result.refresh_token);
    expect(Date.parse(refreshTokenRecords[0].created_at)).not.toBeNaN();
  });
});

describe('AuthService refresh-token rotation race', () => {
  let service: AuthService;
  let module: TestingModule;
  let findRefreshTokenByHash: jest.Mock;
  let rotateRefreshToken: jest.Mock;
  let revokeTokenFamily: jest.Mock;

  const activeToken: RefreshToken = {
    id: 'refresh-123',
    family_id: 'family-123',
    token_hash: createHash('sha256')
      .update('raw-refresh-token')
      .digest('hex'),
    client_id: 'client-123',
    user_id: 'user-123',
    scope: ['read'],
    created_at: new Date().toISOString(),
    expires_at: new Date(Date.now() + 60_000).toISOString(),
    revoked_at: null,
    replaced_by: null,
  };

  beforeEach(async () => {
    findRefreshTokenByHash = jest.fn();
    rotateRefreshToken = jest.fn().mockResolvedValue(false);
    revokeTokenFamily = jest.fn().mockResolvedValue(1);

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
          useValue: {
            findRefreshTokenByHash,
            rotateRefreshToken,
            revokeTokenFamily,
            updateRefreshTokens: jest.fn(),
          },
        },
        {
          provide: OAuthClientService,
          useValue: {
            findOne: jest.fn().mockResolvedValue({
              client_id: 'client-123',
              client_name: 'Example',
              client_type: 'public',
              is_active: true,
            }),
          },
        },
        ...authDependencies,
        AuthService,
      ],
    }).compile();

    service = module.get(AuthService);
  });

  afterEach(async () => {
    await module.close();
  });

  it('preserves the token family, client, user, and scopes on successful rotation', async () => {
    findRefreshTokenByHash.mockResolvedValueOnce(activeToken);
    rotateRefreshToken.mockResolvedValueOnce(true);

    const result = await service.rotateRefreshToken(
      'client-123',
      'raw-refresh-token',
    );

    expect(result.refresh_token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(rotateRefreshToken).toHaveBeenCalledWith(
      activeToken.token_hash,
      activeToken.client_id,
      expect.objectContaining({
        family_id: activeToken.family_id,
        client_id: activeToken.client_id,
        user_id: activeToken.user_id,
        scope: activeToken.scope,
        revoked_at: null,
        replaced_by: null,
      }),
    );
    expect(revokeTokenFamily).not.toHaveBeenCalled();
  });

  it('revokes the family when a previously rotated token is reused', async () => {
    findRefreshTokenByHash.mockResolvedValueOnce({
      ...activeToken,
      revoked_at: new Date().toISOString(),
      replaced_by: 'replacement-123',
    });

    await expect(
      service.rotateRefreshToken(
        'client-123',
        'raw-refresh-token',
      ),
    ).rejects.toThrow('Refresh token has been revoked');

    expect(revokeTokenFamily).toHaveBeenCalledWith(activeToken.family_id);
    expect(rotateRefreshToken).not.toHaveBeenCalled();
  });

  it('does not revoke the family when a manually revoked token is presented', async () => {
    const manuallyRevokedToken = {
      ...activeToken,
      revoked_at: new Date().toISOString(),
      replaced_by: null,
    };
    findRefreshTokenByHash.mockResolvedValueOnce(manuallyRevokedToken);

    await expect(
      service.rotateRefreshToken(
        'client-123',
        'raw-refresh-token',
      ),
    ).rejects.toThrow('Refresh token has been revoked');

    expect(findRefreshTokenByHash).toHaveBeenCalledTimes(1);
    expect(rotateRefreshToken).not.toHaveBeenCalled();
    expect(revokeTokenFamily).not.toHaveBeenCalled();
  });

  it('revokes the token family when a failed rotation reveals the token was already rotated', async () => {
    findRefreshTokenByHash
      .mockResolvedValueOnce(activeToken)
      .mockResolvedValueOnce({
        ...activeToken,
        revoked_at: new Date().toISOString(),
        replaced_by: 'replacement-123',
      });

    await expect(
      service.rotateRefreshToken(
        'client-123',
        'raw-refresh-token',
      ),
    ).rejects.toThrow('Refresh token reuse detected');

    expect(findRefreshTokenByHash).toHaveBeenCalledTimes(2);
    expect(rotateRefreshToken).toHaveBeenCalledTimes(1);
    expect(revokeTokenFamily).toHaveBeenCalledWith(activeToken.family_id);
  });

  it('does not revoke the family when the token was not rotated', async () => {
    findRefreshTokenByHash
      .mockResolvedValueOnce(activeToken)
      .mockResolvedValueOnce(activeToken);

    await expect(
      service.rotateRefreshToken(
        'client-123',
        'raw-refresh-token',
      ),
    ).rejects.toThrow('Failed to rotate refresh token');

    expect(revokeTokenFamily).not.toHaveBeenCalled();
  });
});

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
          provide: REFRESH_TOKEN_STORAGE,
          useValue: { updateRefreshTokens: jest.fn() },
        },
        {
          provide: OAuthClientService,
          useValue: {},
        },
        ...authDependencies,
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
          provide: REFRESH_TOKEN_STORAGE,
          useValue: { updateRefreshTokens: jest.fn() },
        },
        {
          provide: OAuthClientService,
          useValue: oauthClientService,
        },
        ...authDependencies,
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
          provide: REFRESH_TOKEN_STORAGE,
          useValue: { updateRefreshTokens: jest.fn() },
        },
        {
          provide: OAuthClientService,
          useValue: {},
        },
        ...authDependencies,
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
          provide: REFRESH_TOKEN_STORAGE,
          useValue: { updateRefreshTokens: jest.fn() },
        },
        {
          provide: OAuthClientService,
          useValue: {
            findOne: findClient,
            validateRedirectUri: jest.fn().mockResolvedValue(true),
            validateScopes: jest.fn().mockResolvedValue(true),
          },
        },
        ...authDependencies,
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
      ),
    ).resolves.toMatchObject({
      client_id: publicClient.client_id,
      used_at: expect.any(String),
    });

    expect(findClient).toHaveBeenCalledWith({
      client_id: publicClient.client_id,
    });
  });

  it('rejects authorization codes that are not stored', async () => {
    await expect(
      service.redeemAuthorizationCode(
        'C'.repeat(43),
        'v'.repeat(43),
        publicClient.client_id,
        publicClient.redirect_uris[0],
      ),
    ).rejects.toThrow('Authorization code is invalid, expired, or already used');

    expect(findClient).toHaveBeenCalledWith({
      client_id: publicClient.client_id,
    });
    expect(updateAuthorizationCodes).toHaveBeenCalledTimes(1);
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


  describe('AuthService refresh-token revocation', () => {
    let service: AuthService;
    let module: TestingModule;
    let revokeRefreshToken: jest.Mock;
    let findClient: jest.Mock;

    beforeEach(async () => {
      revokeRefreshToken = jest.fn().mockResolvedValue(true);

      findClient = jest.fn().mockResolvedValue({
        client_id: 'client-123',
        client_type: 'public',
        is_active: true,
      });

      module = await Test.createTestingModule({
        providers: [
          ...authDependencies,
          AuthService,
          {
            provide: AUTHORIZATION_CODE_STORAGE,
            useValue: {},
          },
          {
            provide: ACCESS_TOKEN_STORAGE,
            useValue: {},
          },
          {
            provide: PENDING_AUTHORIZATION_STORAGE,
            useValue: {},
          },
          {
            provide: REFRESH_TOKEN_STORAGE,
            useValue: { revokeRefreshToken },
          },
          {
            provide: OAuthClientService,
            useValue: { findOne: findClient },
          },
        ],
      }).compile();

      service = module.get<AuthService>(AuthService);
    });

    afterEach(async () => {
      await module.close();
    });


    it('should revoke a refresh token using its hash and client ID', async () => {
      const rawToken = 'raw-refresh-token';

      const expectedHash = createHash('sha256')
        .update(rawToken)
        .digest('hex');

      await expect(
        service.revokeRefreshToken(rawToken, 'client-123'),
      ).resolves.toBeUndefined();

      expect(revokeRefreshToken).toHaveBeenCalledWith(
        expectedHash,
        'client-123',
      );
    });


    it('should succeed when the refresh token has already been revoked', async () => {
      revokeRefreshToken.mockResolvedValue(false);

      await expect(
        service.revokeRefreshToken('already-revoked-token', 'client-123'),
      ).resolves.toBeUndefined();

      expect(revokeRefreshToken).toHaveBeenCalledTimes(1);
    });


    it('should reject refresh-token revocation for an unknown client', async () => {
      findClient.mockResolvedValue(null);

      await expect(
        service.revokeRefreshToken('raw-refresh-token', 'unknown-client'),
      ).rejects.toThrow('Invalid or inactive client');

      expect(revokeRefreshToken).not.toHaveBeenCalled();
    });

    it('should reject refresh-token revocation for an inactive client', async () => {
      findClient.mockResolvedValue({
        client_id: 'client-123',
        client_type: 'public',
        is_active: false,
      });

      await expect(
        service.revokeRefreshToken('raw-refresh-token', 'client-123'),
      ).rejects.toThrow('Invalid or inactive client');

      expect(revokeRefreshToken).not.toHaveBeenCalled();
    });

    it('should reject refresh-token revocation for a confidential client', async () => {
      findClient.mockResolvedValue({
        client_id: 'client-123',
        client_type: 'confidential',
        is_active: true,
      });

      await expect(
        service.revokeRefreshToken('raw-refresh-token', 'client-123'),
      ).rejects.toThrow('Confidential clients are not supported');

      expect(revokeRefreshToken).not.toHaveBeenCalled();
    });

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
    status: 'pending',
    decided_at: null,
    ...overrides,
  };
}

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
