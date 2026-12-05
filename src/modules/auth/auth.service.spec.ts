import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let service: AuthService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [AuthService],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should store, retrieve, and clear a challenge', async () => {
    await service.storeChallenge('stored-challenge');

    await expect(service.getStoredChallenge()).resolves.toBe('stored-challenge');

    await service.clearChallenge();
    await expect(service.getStoredChallenge()).rejects.toMatchObject({ code: 'ENOENT' });
  });
});
