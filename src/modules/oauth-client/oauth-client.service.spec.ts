import { Test, TestingModule } from '@nestjs/testing';
import { OAuthClientService } from './oauth-client.service';
import { OAuthClient } from './entities/oauth-client.entity';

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

  it('finds a client by client ID or returns null when missing', async () => {
    const client: OAuthClient = {
      client_id: 'client-123',
      client_name: 'Example',
      client_type: 'public',
      redirect_uris: ['https://example.com/callback'],
      allowed_scopes: ['read'],
      is_active: true,
    };
    Reflect.set(service, 'oauthClients', [client]);

    await expect(service.findByClientId('client-123')).resolves.toBe(client);
    await expect(service.findByClientId('missing-client')).resolves.toBeNull();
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
