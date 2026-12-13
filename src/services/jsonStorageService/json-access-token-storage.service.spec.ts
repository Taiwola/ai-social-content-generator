import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AccessToken } from '../../modules/auth/entities/token.entity';
import { JsonAccessTokenStorageService } from './json-access-token-storage.service';

describe('JsonAccessTokenStorageService', () => {
  let storage: JsonAccessTokenStorageService;
  let directory: string;
  let filePath: string;

  const accessToken: AccessToken = {
    id: 'token-123',
    token_hash: 'token-hash',
    client_id: 'client-123',
    user_id: 'user-123',
    scope: ['read'],
    issued_at: '2026-12-06T12:00:00.000Z',
    expires_at: '2026-12-06T13:00:00.000Z',
    revoked_at: null,
  };

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'access-token-storage-'));
    filePath = join(directory, 'access-tokens.json');
    storage = new JsonAccessTokenStorageService(filePath);
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it('accepts valid tokens with a null revoked_at', async () => {
    await writeFile(filePath, JSON.stringify([accessToken]), 'utf8');

    await expect(
      storage.updateAccessTokens((records) => records[0].revoked_at),
    ).resolves.toBeNull();
  });

  it('finds tokens by hash without rewriting the storage file', async () => {
    const contents = JSON.stringify([accessToken]);
    await writeFile(filePath, contents, 'utf8');

    await expect(
      storage.findAccessTokenByHash(accessToken.token_hash),
    ).resolves.toEqual(accessToken);
    await expect(
      storage.findAccessTokenByHash('missing-hash'),
    ).resolves.toBeNull();
    await expect(readFile(filePath, 'utf8')).resolves.toBe(contents);
  });

  it('revokes an active token for the correct client', async () => {
    await writeFile(filePath, JSON.stringify([accessToken]), 'utf8');

    await expect(
      storage.revokeAccessToken(accessToken.token_hash, accessToken.client_id),
    ).resolves.toBe(true);
  });

  it('does not revoke a token for the wrong client', async () => {
    await writeFile(filePath, JSON.stringify([accessToken]), 'utf8');

    await expect(
      storage.revokeAccessToken(accessToken.token_hash, 'wrong-client'),
    ).resolves.toBe(false);
  });

  it('does not revoke an unknown token', async () => {
    await expect(
      storage.revokeAccessToken('unknown-hash', accessToken.client_id),
    ).resolves.toBe(false);
  });

  it('does not revoke the same token twice', async () => {
    await writeFile(filePath, JSON.stringify([accessToken]), 'utf8');

    await expect(
      storage.revokeAccessToken(accessToken.token_hash, accessToken.client_id),
    ).resolves.toBe(true);
    await expect(
      storage.revokeAccessToken(accessToken.token_hash, accessToken.client_id),
    ).resolves.toBe(false);
  });

  it('persists revoked_at when revoking a token', async () => {
    await writeFile(filePath, JSON.stringify([accessToken]), 'utf8');

    await storage.revokeAccessToken(
      accessToken.token_hash,
      accessToken.client_id,
    );

    const storedTokens = JSON.parse(
      await readFile(filePath, 'utf8'),
    ) as AccessToken[];
    expect(storedTokens[0].revoked_at).not.toBeNull();
    expect(Date.parse(storedTokens[0].revoked_at!)).not.toBeNaN();
  });

  it('rejects invalid token dates and revoked_at values', async () => {
    const invalidTokens: Partial<AccessToken>[] = [
      { issued_at: 'not-a-date' },
      { expires_at: 'not-a-date' },
      { revoked_at: 'not-a-date' },
    ];

    for (const invalidToken of invalidTokens) {
      await writeFile(
        filePath,
        JSON.stringify([{ ...accessToken, ...invalidToken }]),
        'utf8',
      );

      await expect(
        storage.updateAccessTokens((records) => records),
      ).rejects.toThrow('has an invalid format');
    }
  });

  it('serializes concurrent updates so neither update is lost', async () => {
    const secondToken = { ...accessToken, id: 'token-456' };

    await Promise.all([
      storage.updateAccessTokens(async (records) => {
        await new Promise((resolve) => setTimeout(resolve, 10));
        records.push(accessToken);
      }),
      storage.updateAccessTokens((records) => {
        records.push(secondToken);
      }),
    ]);

    const storedTokens = JSON.parse(
      await readFile(filePath, 'utf8'),
    ) as AccessToken[];
    expect(storedTokens.map((token) => token.id)).toEqual([
      'token-123',
      'token-456',
    ]);
  });
});
