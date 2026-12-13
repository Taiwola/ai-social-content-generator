import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PendingAuthorization } from '../../modules/auth/entities/pending-authorization.entity';
import { JsonPendingAuthorizationStorageService } from './json-pending-authorization-storage.service';

describe('JsonPendingAuthorizationStorageService', () => {
  let storage: JsonPendingAuthorizationStorageService;
  let directory: string;
  let filePath: string;

  const pendingAuthorization: PendingAuthorization = {
    id: 'pending-123',
    user_id: 'user-123',
    client_id: 'client-123',
    redirect_uri: 'https://client.example/callback',
    scope: ['read'],
    state: 'request-state',
    code_challenge: 'A'.repeat(43),
    code_challenge_method: 'S256',
    created_at: '2026-12-06T12:00:00.000Z',
    expires_at: '2026-12-06T12:10:00.000Z',
    status: 'pending',
    decided_at: null,
  };

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'pending-authorization-'));
    filePath = join(directory, 'pending-authorizations.json');
    storage = new JsonPendingAuthorizationStorageService(filePath);
    await writeFile(filePath, JSON.stringify([pendingAuthorization]), 'utf8');
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it('finds and updates a record only when both its ID and user ID match', async () => {
    await expect(
      storage.findByIdAndUserId('pending-123', 'user-123'),
    ).resolves.toEqual(pendingAuthorization);
    await expect(
      storage.findByIdAndUserId('pending-123', 'different-user'),
    ).resolves.toBeNull();

    await expect(
      storage.updateByIdAndUserId(
        'pending-123',
        'different-user',
        (record) => {
          record.state = 'should-not-change';
        },
      ),
    ).resolves.toBeNull();

    await expect(
      storage.updateByIdAndUserId('pending-123', 'user-123', (record) => {
        record.state = 'approved';
        return record;
      }),
    ).resolves.toMatchObject({ state: 'approved' });

    const storedRecords = JSON.parse(
      await readFile(filePath, 'utf8'),
    ) as PendingAuthorization[];
    expect(storedRecords[0].state).toBe('approved');
  });

  it('creates and persists a new pending authorization', async () => {
    const newRecord = {
      ...pendingAuthorization,
      id: 'pending-new',
    };

    await storage.create(newRecord);

    await expect(
      storage.findByIdAndUserId(newRecord.id, newRecord.user_id),
    ).resolves.toEqual(newRecord);
  });

  it('rejects duplicate pending authorization IDs', async () => {
    await expect(storage.create(pendingAuthorization)).rejects.toThrow(
      'already exists',
    );
  });
});
