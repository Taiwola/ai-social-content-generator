import { Test, TestingModule } from '@nestjs/testing';
import { OAuthClientService } from './oauth-client.service';
import { OAuthClient } from './entities/oauth-client.entity';
import { CreateOAuthClientDto } from './dto/create-oauth-client.dto';
import { Repository } from 'typeorm';
import { getRepositoryToken } from '@nestjs/typeorm';

describe('OauthClientService', () => {
  let service: OAuthClientService;
  let clients: OAuthClient[];

  beforeEach(async () => {
    clients = [];
    const matches = (client: OAuthClient, where: Partial<OAuthClient>) =>
      Object.entries(where).every(
        ([key, value]) => client[key as keyof OAuthClient] === value,
      );
    const repository = {
      create: jest.fn((client) => client),
      save: jest.fn(async (client: OAuthClient) => {
        clients.push(client);
        return client;
      }),
      findAndCount: jest.fn(async ({ where }) => {
        const found = clients.filter((client) => matches(client, where));
        return [found, found.length] as [OAuthClient[], number];
      }),
      findOne: jest.fn(async ({ where }) =>
        clients.find((client) => matches(client, where)) ?? null,
      ),
      findOneBy: jest.fn(async (where) =>
        clients.find((client) => matches(client, where)) ?? null,
      ),
      exists: jest.fn(async ({ where }) =>
        clients.some((client) => matches(client, where)),
      ),
      merge: jest.fn((client, data) => Object.assign(client, data)),
      delete: jest.fn(async (where) => {
        const matching = clients.filter((client) => matches(client, where));
        clients = clients.filter((client) => !matches(client, where));
        return { affected: matching.length };
      }),
    } as unknown as Repository<OAuthClient>;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OAuthClientService,
        { provide: getRepositoryToken(OAuthClient), useValue: repository },
      ],
    }).compile();

    service = module.get<OAuthClientService>(OAuthClientService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('creates an active client with a generated client ID', async () => {
    const dto: CreateOAuthClientDto = {
      client_name: 'Example',
      client_type: 'public',
      redirect_uris: ['https://example.com/callback'],
      allowed_scopes: ['read'],
    };

    const client = await service.create(dto);

    expect(client).toMatchObject({
      client_name: 'Example',
      client_type: 'public',
      redirect_uris: dto.redirect_uris,
      allowed_scopes: dto.allowed_scopes,
      is_active: true,
    });
    expect(client.client_id).toMatch(/^[a-f0-9]{32}$/);
    await expect(service.findOne({ client_id: client.client_id })).resolves.toBe(client);
  });

  it('returns the client matching every supplied filter field', async () => {
    const client: OAuthClient = {
      client_id: 'client-123',
      client_name: 'Example',
      client_type: 'public',
      redirect_uris: ['https://example.com/callback'],
      allowed_scopes: ['read'],
      is_active: true,
    };
    clients.push(client);

    await expect(
      service.findOne({ client_id: 'client-123', is_active: true }),
    ).resolves.toBe(client);
    await expect(
      service.findOne({ client_id: 'client-123', is_active: false }),
    ).resolves.toBeNull();
  });

  it('returns whether any client matches the filter', async () => {
    const client: OAuthClient = {
      client_id: 'client-123',
      client_name: 'Example',
      client_type: 'public',
      redirect_uris: ['https://example.com/callback'],
      allowed_scopes: ['read'],
      is_active: true,
    };
    clients.push(client);

    await expect(service.exists({ client_type: 'public' })).resolves.toBe(true);
    await expect(service.exists({ client_type: 'confidential' })).resolves.toBe(false);
  });
});
