import { Test, TestingModule } from '@nestjs/testing';
import { join } from 'node:path';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JsonStorageService } from '../../services/jsonStorageService/jsonStorage.service';

describe('AuthController', () => {
  let controller: AuthController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        {
          provide: JsonStorageService,
          useFactory: () =>
            new JsonStorageService(
              join(process.cwd(), '.temp', 'authorization-codes.json'),
            ),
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
