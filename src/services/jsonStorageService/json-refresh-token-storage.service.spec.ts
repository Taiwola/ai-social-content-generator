import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { RefreshToken } from '../../modules/auth/entities/refresh-token.entity';
import { JsonRefreshTokenStorageService } from './json-refresh-token-storage.service';

describe('JsonRefreshTokenStorageService', () => {
  let storage: JsonRefreshTokenStorageService;
  let directory: string;
  let filePath: string;

  const refreshToken: RefreshToken = {
    id: 'refresh-123',
    family_id: 'family-123',
    token_hash: 'refresh-token-hash',
    client_id: 'client-123',
    user_id: 'user-123',
    scope: ['read'],
    created_at: '2026-12-13T12:00:00.000Z',
    expires_at: '2027-01-13T12:00:00.000Z',
    revoked_at: null,
    replaced_by: null,
  };

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'refresh-token-storage-'));
    filePath = join(directory, 'refresh-tokens.json');
    storage = new JsonRefreshTokenStorageService(filePath);
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it('finds a refresh token by hash without rewriting the storage file', async () => {
    const contents = JSON.stringify([refreshToken]);
    await writeFile(filePath, contents, 'utf8');

    await expect(
      storage.findRefreshTokenByHash(refreshToken.token_hash),
    ).resolves.toEqual(refreshToken);
    await expect(
      storage.findRefreshTokenByHash('missing-hash'),
    ).resolves.toBeNull();
    await expect(readFile(filePath, 'utf8')).resolves.toBe(contents);
  });

  it('revokes a token only for the matching client and only once', async () => {
    await writeFile(filePath, JSON.stringify([refreshToken]), 'utf8');

    await expect(
      storage.revokeRefreshToken(refreshToken.token_hash, 'wrong-client'),
    ).resolves.toBe(false);
    await expect(
      storage.revokeRefreshToken(refreshToken.token_hash, refreshToken.client_id),
    ).resolves.toBe(true);
    await expect(
      storage.revokeRefreshToken(refreshToken.token_hash, refreshToken.client_id),
    ).resolves.toBe(false);

    const storedTokens = JSON.parse(
      await readFile(filePath, 'utf8'),
    ) as RefreshToken[];
    expect(Date.parse(storedTokens[0].revoked_at!)).not.toBeNaN();
  });

  it('revokes a matching unexpired token and records its replacement', async () => {
    await writeFile(filePath, JSON.stringify([refreshToken]), 'utf8');

    await expect(
      storage.RefreshTokenStorage(
        refreshToken.token_hash,
        refreshToken.client_id,
        'replacement-token-id',
      ),
    ).resolves.toBe(true);

    const storedTokens = JSON.parse(
      await readFile(filePath, 'utf8'),
    ) as RefreshToken[];
    expect(storedTokens[0]).toMatchObject({
      replaced_by: 'replacement-token-id',
    });
    expect(Date.parse(storedTokens[0].revoked_at!)).not.toBeNaN();
  });

  it.each([
    ['unknown token', 'unknown-hash', refreshToken.client_id, refreshToken.expires_at],
    ['wrong client', refreshToken.token_hash, 'wrong-client', refreshToken.expires_at],
    [
      'expired token',
      refreshToken.token_hash,
      refreshToken.client_id,
      '2020-01-01T00:00:00.000Z',
    ],
  ])(
    'does not replace a %s',
    async (_reason, tokenHash, clientId, expiresAt) => {
      await writeFile(
        filePath,
        JSON.stringify([{ ...refreshToken, expires_at: expiresAt }]),
        'utf8',
      );

      await expect(
        storage.RefreshTokenStorage(tokenHash, clientId, 'replacement-id'),
      ).resolves.toBe(false);

      const storedTokens = JSON.parse(
        await readFile(filePath, 'utf8'),
      ) as RefreshToken[];
      expect(storedTokens[0].revoked_at).toBeNull();
      expect(storedTokens[0].replaced_by).toBeNull();
    },
  );

  it('validates required dates and nullable refresh-token fields', async () => {
    const missingFamilyId: Partial<RefreshToken> = { ...refreshToken };
    delete missingFamilyId.family_id;

    const invalidTokens: unknown[] = [
      { ...refreshToken, created_at: 'not-a-date' },
      { ...refreshToken, expires_at: 'not-a-date' },
      { ...refreshToken, revoked_at: 'not-a-date' },
      { ...refreshToken, revoked_at: 123 },
      { ...refreshToken, replaced_by: 123 },
      missingFamilyId,
      { ...refreshToken, family_id: '' },
      { ...refreshToken, family_id: '   ' },
      { ...refreshToken, family_id: 123 },
    ];

    for (const invalidToken of invalidTokens) {
      await writeFile(
        filePath,
        JSON.stringify([invalidToken]),
        'utf8',
      );

      await expect(
        storage.updateRefreshTokens((records) => records),
      ).rejects.toThrow('has an invalid format');
    }
  });

  it('serializes concurrent updates so neither token is lost', async () => {
    const anotherToken = { ...refreshToken, id: 'refresh-456' };

    await Promise.all([
      storage.updateRefreshTokens(async (records) => {
        await new Promise((resolve) => setTimeout(resolve, 10));
        records.push(refreshToken);
      }),
      storage.updateRefreshTokens((records) => {
        records.push(anotherToken);
      }),
    ]);

    const storedTokens = JSON.parse(
      await readFile(filePath, 'utf8'),
    ) as RefreshToken[];
    expect(storedTokens.map((token) => token.id)).toEqual([
      'refresh-123',
      'refresh-456',
    ]);
  });
});
