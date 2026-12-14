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


  it('should preserve the existing refresh token when Google does not return a new one', () => {
    service.saveGoogleAccount(
      'user-1',
      'google-123',
      'user@example.com',
      {
        access_token: 'first-access-token',
        refresh_token: 'original-refresh-token',
        expiry_date: Date.now() + 3600000,
        scope: 'openid email profile',
      },
    );

    const updatedAccount = service.saveGoogleAccount(
      'user-1',
      'google-123',
      'user@example.com',
      {
        access_token: 'new-access-token',
        expiry_date: Date.now() + 7200000,
        scope: 'openid email profile',
      },
    );

    expect(updatedAccount.refreshToken).toBe('original-refresh-token');
    expect(updatedAccount.accessToken).toBe('new-access-token');
  });

  it('should convert Google token expiry into a Date', () => {
    const expiryDate = Date.now() + 3600000;

    const result = service.saveGoogleAccount(
      'user-1',
      'google-123',
      'user@example.com',
      {
        access_token: 'access-token',
        expiry_date: expiryDate,
        scope: 'openid email profile',
      },
    );

    expect(result.expiresAt).toEqual(new Date(expiryDate));
  });


  it('should reject saving a Google account without an access token', () => {
    expect(() =>
      service.saveGoogleAccount(
        'user-1',
        'google-123',
        'user@example.com',
        {
          refresh_token: 'refresh-token',
        },
      ),
    ).toThrow('Google access token is missing');
  });


  it('should convert Google scopes into an array', () => {
    const result = service.saveGoogleAccount(
      'user-1',
      'google-123',
      'user@example.com',
      {
        access_token: 'access-token',
        scope: 'openid email profile',
      },
    );

    expect(result.scopes).toEqual([
      'openid',
      'email',
      'profile',
    ]);
  });
});
