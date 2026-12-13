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

  it('revokes all active tokens in a family and returns their count', async () => {
    const records: RefreshToken[] = [
      refreshToken,
      {
        ...refreshToken,
        id: 'refresh-456',
        token_hash: 'refresh-token-hash-456',
      },
    ];
    await writeFile(filePath, JSON.stringify(records), 'utf8');

    await expect(
      storage.revokeTokenFamily(refreshToken.family_id),
    ).resolves.toBe(2);

    const storedTokens = JSON.parse(
      await readFile(filePath, 'utf8'),
    ) as RefreshToken[];
    expect(storedTokens).toHaveLength(2);
    expect(
      storedTokens.every((record) => record.revoked_at !== null),
    ).toBe(true);
    expect(
      storedTokens.every((record) => Number.isFinite(Date.parse(record.revoked_at!))),
    ).toBe(true);
  });

  it('leaves already-revoked family tokens unchanged and excludes them from the count', async () => {
    const previouslyRevokedAt = '2026-12-13T12:30:00.000Z';
    const records: RefreshToken[] = [
      refreshToken,
      {
        ...refreshToken,
        id: 'refresh-revoked',
        token_hash: 'refresh-token-hash-revoked',
        revoked_at: previouslyRevokedAt,
      },
    ];
    await writeFile(filePath, JSON.stringify(records), 'utf8');

    await expect(
      storage.revokeTokenFamily(refreshToken.family_id),
    ).resolves.toBe(1);

    const storedTokens = JSON.parse(
      await readFile(filePath, 'utf8'),
    ) as RefreshToken[];
    expect(storedTokens[0].revoked_at).not.toBeNull();
    expect(storedTokens[1].revoked_at).toBe(previouslyRevokedAt);
  });

  it('leaves tokens from other families untouched', async () => {
    const otherFamilyToken: RefreshToken = {
      ...refreshToken,
      id: 'refresh-other-family',
      family_id: 'family-other',
      token_hash: 'refresh-token-hash-other',
    };
    await writeFile(
      filePath,
      JSON.stringify([refreshToken, otherFamilyToken]),
      'utf8',
    );

    await expect(
      storage.revokeTokenFamily(refreshToken.family_id),
    ).resolves.toBe(1);

    const storedTokens = JSON.parse(
      await readFile(filePath, 'utf8'),
    ) as RefreshToken[];
    expect(storedTokens[0].revoked_at).not.toBeNull();
    expect(storedTokens[1].revoked_at).toBeNull();
  });

  it('returns zero when a family has no active tokens', async () => {
    const records: RefreshToken[] = [
      {
        ...refreshToken,
        revoked_at: '2026-12-13T12:30:00.000Z',
      },
    ];
    await writeFile(filePath, JSON.stringify(records), 'utf8');

    await expect(
      storage.revokeTokenFamily(refreshToken.family_id),
    ).resolves.toBe(0);

    const storedTokens = JSON.parse(
      await readFile(filePath, 'utf8'),
    ) as RefreshToken[];
    expect(storedTokens[0].revoked_at).toBe(records[0].revoked_at);
  });

  it('rotates a matching unexpired token and records its replacement', async () => {
    const replacement: RefreshToken = {
      ...refreshToken,
      id: 'refresh-456',
      token_hash: 'replacement-token-hash',
      created_at: new Date().toISOString(),
    };
    await writeFile(filePath, JSON.stringify([refreshToken]), 'utf8');

    await expect(
      storage.rotateRefreshToken(
        refreshToken.token_hash,
        refreshToken.client_id,
        replacement,
      ),
    ).resolves.toBe(true);

    const storedTokens = JSON.parse(
      await readFile(filePath, 'utf8'),
    ) as RefreshToken[];
    expect(storedTokens[0]).toMatchObject({
      revoked_at: expect.any(String),
      replaced_by: replacement.id,
    });
    expect(Date.parse(storedTokens[0].revoked_at!)).not.toBeNaN();
    expect(storedTokens).toHaveLength(2);
    expect(storedTokens[1]).toEqual(replacement);
  });

  it('allows only one concurrent rotation of the same refresh token', async () => {
    const replacements: RefreshToken[] = [
      {
        ...refreshToken,
        id: 'refresh-456',
        token_hash: 'replacement-token-hash-1',
        created_at: new Date().toISOString(),
      },
      {
        ...refreshToken,
        id: 'refresh-789',
        token_hash: 'replacement-token-hash-2',
        created_at: new Date().toISOString(),
      },
    ];
    await writeFile(filePath, JSON.stringify([refreshToken]), 'utf8');

    const results = await Promise.all(
      replacements.map((replacement) =>
        storage.rotateRefreshToken(
          refreshToken.token_hash,
          refreshToken.client_id,
          replacement,
        ),
      ),
    );

    expect(results).toHaveLength(2);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(results.filter((result) => !result)).toHaveLength(1);

    const storedTokens = JSON.parse(
      await readFile(filePath, 'utf8'),
    ) as RefreshToken[];
    expect(storedTokens).toHaveLength(2);
    expect(
      replacements.some(
        (replacement) => replacement.id === storedTokens[0].replaced_by,
      ),
    ).toBe(true);
  });

  it.each([
    {
      caseName: 'unknown token',
      tokenHash: 'unknown-hash',
      clientId: refreshToken.client_id,
      expiresAt: refreshToken.expires_at,
      revokedAt: null,
    },
    {
      caseName: 'wrong client',
      tokenHash: refreshToken.token_hash,
      clientId: 'wrong-client',
      expiresAt: refreshToken.expires_at,
      revokedAt: null,
    },
    {
      caseName: 'expired token',
      tokenHash: refreshToken.token_hash,
      clientId: refreshToken.client_id,
      expiresAt: '2020-01-01T00:00:00.000Z',
      revokedAt: null,
    },
    {
      caseName: 'already revoked token',
      tokenHash: refreshToken.token_hash,
      clientId: refreshToken.client_id,
      expiresAt: refreshToken.expires_at,
      revokedAt: '2026-12-13T12:30:00.000Z',
    },
  ])(
    'does not rotate a $caseName',
    async ({ tokenHash, clientId, expiresAt, revokedAt }) => {
      await writeFile(
        filePath,
        JSON.stringify([
          {
            ...refreshToken,
            expires_at: expiresAt,
            revoked_at: revokedAt,
          },
        ]),
        'utf8',
      );

      await expect(
        storage.rotateRefreshToken(tokenHash, clientId, refreshToken),
      ).resolves.toBe(false);

      const storedTokens = JSON.parse(
        await readFile(filePath, 'utf8'),
      ) as RefreshToken[];
      expect(storedTokens[0].revoked_at).toBe(revokedAt);
      expect(storedTokens[0].replaced_by).toBeNull();
    },
  );

  it('does not modify records when the replacement token is invalid', async () => {
    const invalidReplacement: RefreshToken = {
      ...refreshToken,
      id: 'refresh-456',
      token_hash: 'replacement-token-hash',
      family_id: ' ',
    };
    await writeFile(filePath, JSON.stringify([refreshToken], null, 2), 'utf8');

    await expect(
      storage.rotateRefreshToken(
        refreshToken.token_hash,
        refreshToken.client_id,
        invalidReplacement,
      ),
    ).resolves.toBe(false);

    const storedContents = await readFile(filePath, 'utf8');
    expect(JSON.parse(storedContents)).toEqual([refreshToken]);
  });

  it('rejects a replacement token from a different family without modifying records', async () => {
    const replacement: RefreshToken = {
      ...refreshToken,
      id: 'refresh-456',
      family_id: 'different-family',
      token_hash: 'replacement-token-hash',
      created_at: new Date().toISOString(),
    };
    await writeFile(filePath, JSON.stringify([refreshToken], null, 2), 'utf8');

    await expect(
      storage.rotateRefreshToken(
        refreshToken.token_hash,
        refreshToken.client_id,
        replacement,
      ),
    ).resolves.toBe(false);

    const storedContents = await readFile(filePath, 'utf8');
    expect(JSON.parse(storedContents)).toEqual([refreshToken]);
  });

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
