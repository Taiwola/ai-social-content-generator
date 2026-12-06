import { Test, TestingModule } from '@nestjs/testing';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AuthService } from './auth.service';
import { AuthorizationCode } from './entities/auth.entity';
import { ACCESS_TOKEN_STORAGE } from '../../services/jsonStorageService/access-token-storage.interface';
import { JsonStorageService } from '../../services/jsonStorageService/jsonStorage.service';
import { AUTHORIZATION_CODE_STORAGE } from '../../services/jsonStorageService/authorization-code-storage.interface';

describe('AuthService', () => {
  let service: AuthService;
  let module: TestingModule;
  let temporaryDirectory: string;
  let storagePath: string;

  beforeEach(async () => {
    temporaryDirectory = await mkdtemp(join(tmpdir(), 'auth-service-'));
    storagePath = join(temporaryDirectory, 'authorization-codes.json');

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
      client_id: `client-${index}`,
      user_id: `user-${index}`,
      code_challenge: service.generateCodeChallenge(verifier),
      code_challenge_method: 'S256',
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
        service.redeemAuthorizationCode(authorization.code, verifiers[index]),
      ),
    );

    await expect(
      service.redeemAuthorizationCode(authorizations[0].code, verifiers[0]),
    ).rejects.toThrow('already used');
  });

  it('does not consume an authorization code when the verifier is wrong', async () => {
    const verifier = service.generateCodeVerifier();
    const authorization = await service.createAuthorizationCode({
      client_id: 'client',
      user_id: 'user',
      code_challenge: service.generateCodeChallenge(verifier),
      code_challenge_method: 'S256',
    });

    await expect(
      service.redeemAuthorizationCode(
        authorization.code,
        service.generateCodeVerifier(),
      ),
    ).rejects.toThrow('Invalid code verifier');

    await expect(
      service.redeemAuthorizationCode(authorization.code, verifier),
    ).resolves.toMatchObject({ client_id: 'client', user_id: 'user' });
  });

  it('rejects malformed authorization records in the JSON file', async () => {
    await writeFile(storagePath, JSON.stringify([{ id: 'invalid' }]), 'utf8');

    await expect(
      service.createAuthorizationCode({
        client_id: 'client',
        user_id: 'user',
        code_challenge: service.generateCodeChallenge(
          service.generateCodeVerifier(),
        ),
        code_challenge_method: 'S256',
      }),
    ).rejects.toThrow('invalid format');
  });
});
