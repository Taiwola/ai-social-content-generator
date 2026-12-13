import { Test, TestingModule } from '@nestjs/testing';
import { join } from 'node:path';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { ACCESS_TOKEN_STORAGE } from '../../services/jsonStorageService/access-token-storage.interface';
import { JsonStorageService } from '../../services/jsonStorageService/jsonStorage.service';
import { AUTHORIZATION_CODE_STORAGE } from '../../services/jsonStorageService/authorization-code-storage.interface';
import { PENDING_AUTHORIZATION_STORAGE } from '../../services/jsonStorageService/pending-authorization-storage.interface';
import { REFRESH_TOKEN_STORAGE } from '../../services/jsonStorageService/refresh-token-storage.interface';
import { OAuthClientService } from '../oauth-client/oauth-client.service';

describe('AuthController', () => {
  let controller: AuthController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        {
          provide: AUTHORIZATION_CODE_STORAGE,
          useFactory: () =>
            new JsonStorageService(
              join(process.cwd(), '.temp', 'authorization-codes.json'),
            ),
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
          useValue: {},
        },
        {
          provide: OAuthClientService,
          useValue: {},
        },
        AuthService,
      ],
    }).compile();

    controller = module.get<AuthController>(AuthController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
