import { Test, TestingModule } from '@nestjs/testing';
import { join } from 'node:path';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { ACCESS_TOKEN_STORAGE } from '../../services/jsonStorageService/access-token-storage.interface';
import { JsonStorageService } from '../../services/jsonStorageService/jsonStorage.service';
import { AUTHORIZATION_CODE_STORAGE } from '../../services/jsonStorageService/authorization-code-storage.interface';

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
        AuthService,
      ],
    }).compile();

    controller = module.get<AuthController>(AuthController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
