import { Test, TestingModule } from '@nestjs/testing';
import { GoogleAuthService } from './google-auth.service';
import { GoogleAccountStorage } from './google-account.storage';

describe('GoogleAuthService', () => {
  let service: GoogleAuthService;
  let accountStorage: GoogleAccountStorage;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [GoogleAuthService, GoogleAccountStorage],
    }).compile();

    service = module.get<GoogleAuthService>(GoogleAuthService);
    accountStorage = module.get<GoogleAccountStorage>(GoogleAccountStorage);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should save a Google account with its refresh token', () => {
    const tokens = {
      access_token: 'access-token',
      refresh_token: 'original-refresh-token',
      expiry_date: Date.now() + 3600000,
      scope: 'openid email profile',
    };

    const result = service.saveGoogleAccount(
      'user-1',
      'google-123',
      'user@example.com',
      tokens,
    );

    expect(result.refreshToken).toBe('original-refresh-token');
    expect(accountStorage.findByUserId('user-1')).toEqual(result);
  });

  it('preserves the existing refresh token when Google does not return a new one', () => {
    service.saveGoogleAccount('user-1', 'google-123', 'user@example.com', {
      access_token: 'original-access-token',
      refresh_token: 'original-refresh-token',
    });

    const updatedAccount = service.saveGoogleAccount(
      'user-1',
      'google-123',
      'user@example.com',
      { access_token: 'updated-access-token' },
    );

    expect(updatedAccount.refreshToken).toBe('original-refresh-token');
    expect(accountStorage.findByUserId('user-1')?.refreshToken).toBe(
      'original-refresh-token',
    );
  });
});
