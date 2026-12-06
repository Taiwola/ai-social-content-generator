import { Test, TestingModule } from '@nestjs/testing';
import { OAuthClientService } from './oauth-client.service';
import { OAuthClient } from './entities/oauth-client.entity';
import { CreateOAuthClientDto } from './dto/create-oauth-client.dto';

describe('OauthClientService', () => {
  let service: OAuthClientService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [OAuthClientService],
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
    Reflect.set(service, 'oauthClients', [client]);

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
    Reflect.set(service, 'oauthClients', [client]);

    await expect(service.exists({ client_type: 'public' })).resolves.toBe(true);
    await expect(service.exists({ client_type: 'confidential' })).resolves.toBe(false);
  });
});
