import { Test, TestingModule } from '@nestjs/testing';
import { GoogleAuthService } from './google-auth.service';
import { GoogleAccountStorage } from './google-account.storage';
import { GoogleTokenEncryptionService } from './google-token-encryption.service';
import { RedisService } from '../../services/redis/redis.service';

jest.mock('./google-account.storage', () => ({
  GoogleAccountStorage: class {
    private readonly accounts = new Map<
      string,
      {
        userId: string;
        googleAccountId: string;
        email: string;
        accessToken: string;
        refreshToken: string | null;
        expiresAt: Date | null;
        scopes: string[];
      }
    >();

    async save(account: {
      userId: string;
      googleAccountId: string;
      email: string;
      accessToken: string;
      refreshToken: string | null;
      expiresAt: Date | null;
      scopes: string[];
    }) {
      this.accounts.set(account.userId, account);
      return account;
    }

    async findByUserId(userId: string) {
      return this.accounts.get(userId);
    }

    async findByGoogleAccountId(googleAccountId: string) {
      return [...this.accounts.values()].find(
        (account) => account.googleAccountId === googleAccountId,
      );
    }

    async deleteByUserId(userId: string) {
      return this.accounts.delete(userId);
    }
  },
}));

const redisServiceMock = {
  set: jest.fn(),
  get: jest.fn(),
  getAndDelete: jest.fn(),
};

describe('GoogleAuthService', () => {
  let service: GoogleAuthService;
  let accountStorage: GoogleAccountStorage;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GoogleAuthService,
        GoogleAccountStorage,
        {
          provide: GoogleTokenEncryptionService,
          useValue: {
            encrypt: (value: string) => value,
            decrypt: (value: string) => value,
          },
        },
        {
          provide: RedisService,
          useValue: redisServiceMock,
        },
      ],
    }).compile();

    service = module.get<GoogleAuthService>(GoogleAuthService);
    accountStorage = module.get<GoogleAccountStorage>(GoogleAccountStorage);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should save a Google account with its refresh token', async () => {
    const tokens = {
      access_token: 'access-token',
      refresh_token: 'original-refresh-token',
      expiry_date: Date.now() + 3600000,
      scope: 'openid email profile',
    };

    const result = await service.saveGoogleAccount(
      'user-1',
      'google-123',
      'user@example.com',
      tokens,
    );

    const refreshToken = result.refreshToken;
    expect(
      refreshToken ? service['tokenEncryption'].decrypt(refreshToken) : null,
    ).toBe('original-refresh-token');
    expect(await accountStorage.findByUserId('user-1')).toEqual(result);
  });

  it('should preserve the existing refresh token when Google does not return a new one', async () => {
    await service.saveGoogleAccount(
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

    const updatedAccount = await service.saveGoogleAccount(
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

  it('should convert Google token expiry into a Date', async () => {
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

    expect((await result).expiresAt).toEqual(new Date(expiryDate));
  });


  it('should reject saving a Google account without an access token', async () => {
    await expect(
      service.saveGoogleAccount(
        'user-1',
        'google-123',
        'user@example.com',
        {
          refresh_token: 'refresh-token',
        },
      ),
    ).rejects.toThrow('Google access token is missing');
  });


  it('should convert Google scopes into an array', async () => {
    const result = service.saveGoogleAccount(
      'user-1',
      'google-123',
      'user@example.com',
      {
        access_token: 'access-token',
        scope: 'openid email profile',
      },
    );

    expect((await result).scopes).toEqual([
      'openid',
      'email',
      'profile',
    ]);

  });

  it('should generate and store OAuth state in Redis with a 10-minute TTL', async () => {
    redisServiceMock.set.mockResolvedValue('OK');

    const result = await service.generateState('user-123');

    expect(result.state).toMatch(/^[a-f0-9]{64}$/);
    expect(result.codeVerifier).toMatch(/^[A-Za-z0-9_-]{43}$/);

    expect(redisServiceMock.set).toHaveBeenCalledWith(
      `google:oauth:state:${result.state}`,
      JSON.stringify({
        userId: 'user-123',
        codeVerifier: result.codeVerifier,
      }),
      600,
    );
  });

  it('should validate and consume a valid OAuth state', async () => {
    redisServiceMock.getAndDelete.mockResolvedValue(
      JSON.stringify({
        userId: 'user-123',
        codeVerifier: 'test-code-verifier',
      }),
    );

    const result = await service.validateState('test-state');

    expect(redisServiceMock.getAndDelete).toHaveBeenCalledWith(
      'google:oauth:state:test-state',
    );

    expect(result).toEqual({
      valid: true,
      userId: 'user-123',
      codeVerifier: 'test-code-verifier',
    });
  });

  it('should reject a missing or already-consumed OAuth state', async () => {
    redisServiceMock.getAndDelete.mockResolvedValue(null);

    const result = await service.validateState('missing-state');

    expect(result).toEqual({ valid: false });
  });

  it('should reject malformed OAuth state data', async () => {
    redisServiceMock.getAndDelete.mockResolvedValue('invalid-json');

    const result = await service.validateState('malformed-state');

    expect(result).toEqual({ valid: false });
  });

  it('should reject OAuth state data with missing fields', async () => {
    redisServiceMock.getAndDelete.mockResolvedValue(
      JSON.stringify({ userId: 'user-123' }),
    );

    const result = await service.validateState('incomplete-state');

    expect(result).toEqual({ valid: false });
  });


  describe('refreshGoogleAccessToken', () => {
    const userId = 'user-123';
    const refreshToken = 'decrypted-refresh-token';

    const linkedAccount = {
      userId,
      googleAccountId: 'google-123',
      email: 'user@example.com',
      accessToken: 'old-encrypted-access-token',
      refreshToken: 'old-encrypted-refresh-token',
      expiresAt: new Date(),
      scopes: ['openid', 'email', 'profile'],
    };

    const credentials = {
      access_token: 'new-access-token',
      refresh_token: 'new-refresh-token',
      expiry_date: Date.now() + 3600000,
      scope: 'openid email profile',
      token_type: 'Bearer',
    };

    let refreshAccessTokenSpy: jest.SpyInstance;
    let setCredentialsSpy: jest.SpyInstance;

    beforeEach(() => {
      jest.spyOn(service, 'getDecryptedRefreshToken')
        .mockResolvedValue(refreshToken);

      jest.spyOn(service, 'getLinkedGoogleAccount')
        .mockResolvedValue(linkedAccount);

      jest.spyOn(service, 'saveGoogleAccount')
        .mockResolvedValue(linkedAccount);

      const oauth2Client = {
        setCredentials: jest.fn(),
        refreshAccessToken: jest.fn(),
      };

      jest
        .spyOn(service as any, 'createOAuth2Client')
        .mockReturnValue(oauth2Client);

      setCredentialsSpy = oauth2Client.setCredentials as any;
      refreshAccessTokenSpy = oauth2Client.refreshAccessToken as any;
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('should use the decrypted refresh token to request new credentials', async () => {
      refreshAccessTokenSpy.mockResolvedValue({
        credentials,
      });

      await service.refreshGoogleAccessToken(userId);

      expect(service.getDecryptedRefreshToken).toHaveBeenCalledWith(userId);

      expect(setCredentialsSpy).toHaveBeenCalledWith({
        refresh_token: refreshToken,
      });

      expect(refreshAccessTokenSpy).toHaveBeenCalled();
    });

    it('should return safe metadata after successfully refreshing the access token', async () => {
      refreshAccessTokenSpy.mockResolvedValue({
        credentials,
      });

      const result = await service.refreshGoogleAccessToken(userId);

      expect(result).toEqual({
        message: 'Google access token refreshed successfully',
        expiresAt: new Date(credentials.expiry_date),
      });

      expect(result).not.toHaveProperty('access_token');
      expect(result).not.toHaveProperty('refresh_token');
    });

    it('should save the refreshed credentials for the linked account', async () => {
      refreshAccessTokenSpy.mockResolvedValue({
        credentials,
      });

      await service.refreshGoogleAccessToken(userId);

      expect(service.saveGoogleAccount).toHaveBeenCalledWith(
        userId,
        linkedAccount.googleAccountId,
        linkedAccount.email,
        credentials,
      );
    });

    it('should preserve the stored refresh token when Google omits it during refresh', async () => {
      jest.spyOn(service, 'getDecryptedRefreshToken').mockRestore();
      jest.spyOn(service, 'getLinkedGoogleAccount').mockRestore();
      jest.spyOn(service, 'saveGoogleAccount').mockRestore();

      await service.saveGoogleAccount(
        userId,
        linkedAccount.googleAccountId,
        linkedAccount.email,
        {
          access_token: 'old-access-token',
          refresh_token: 'original-refresh-token',
          expiry_date: Date.now() + 1800000,
          scope: 'openid email profile',
        },
      );

      refreshAccessTokenSpy.mockResolvedValue({
        credentials: {
          access_token: 'refreshed-access-token',
          expiry_date: Date.now() + 3600000,
          scope: 'openid email profile',
        },
      });

      await service.refreshGoogleAccessToken(userId);

      const updatedAccount = await accountStorage.findByUserId(userId);

      expect(updatedAccount?.refreshToken).toBe('original-refresh-token');
      expect(updatedAccount?.accessToken).toBe('refreshed-access-token');
    });

    it('should return null expiry when Google omits the expiry date', async () => {
      refreshAccessTokenSpy.mockResolvedValue({
        credentials: {
          access_token: 'refreshed-access-token',
          refresh_token: 'new-refresh-token',
          scope: 'openid email profile',
        },
      });

      const result = await service.refreshGoogleAccessToken(userId);

      expect(result).toEqual({
        message: 'Google access token refreshed successfully',
        expiresAt: null,
      });

      expect(service.saveGoogleAccount).toHaveBeenCalled();
    });

    it('should reject when Google returns no access token and avoid saving credentials', async () => {
      refreshAccessTokenSpy.mockResolvedValue({
        credentials: {
          refresh_token: 'new-refresh-token',
          expiry_date: Date.now() + 3600000,
          scope: 'openid email profile',
        },
      });

      await expect(
        service.refreshGoogleAccessToken(userId),
      ).rejects.toThrow('Google did not return a new access token');

      expect(service.saveGoogleAccount).not.toHaveBeenCalled();
    });

    it('should reject when the Google account is no longer linked', async () => {
      jest.spyOn(service, 'getLinkedGoogleAccount').mockResolvedValue(undefined);

      refreshAccessTokenSpy.mockResolvedValue({
        credentials,
      });

      await expect(
        service.refreshGoogleAccessToken(userId),
      ).rejects.toThrow('No Google account is linked to this user');

      expect(service.saveGoogleAccount).not.toHaveBeenCalled();
    });

    it('should reject when the user has no available refresh token', async () => {
      jest.spyOn(service, 'getDecryptedRefreshToken')
        .mockImplementation(() => {
          throw new Error('Google refresh token is unavailable');
        });

      await expect(
        service.refreshGoogleAccessToken(userId),
      ).rejects.toThrow('Google refresh token is unavailable');

      expect(refreshAccessTokenSpy).not.toHaveBeenCalled();
    });

    it('should reject when Google fails to refresh the access token', async () => {
      refreshAccessTokenSpy.mockRejectedValue(
        new Error('Google refresh request failed'),
      );

      await expect(
        service.refreshGoogleAccessToken(userId),
      ).rejects.toThrow('Google refresh request failed');
    });
  });


  describe('disconnectGoogleAccount', () => {
    const userId = 'user-123';

    const linkedAccount = {
      userId,
      googleAccountId: 'google-123',
      email: 'user@example.com',
      accessToken: 'encrypted-access-token',
      refreshToken: 'encrypted-refresh-token',
      expiresAt: new Date(),
      scopes: ['openid', 'email', 'profile'],
    };

    let revokeTokenSpy: jest.SpyInstance;
    let decryptSpy: jest.SpyInstance;
    let deleteAccountSpy: jest.SpyInstance;

    beforeEach(() => {
      jest.spyOn(service, 'getLinkedGoogleAccount')
        .mockResolvedValue(linkedAccount);

      decryptSpy = jest.spyOn(
        (service as any).tokenEncryption,
        'decrypt',
      ).mockReturnValue('decrypted-refresh-token');

      const oauth2Client = {
        revokeToken: jest.fn().mockResolvedValue({}),
      };

      jest
        .spyOn(service as any, 'createOAuth2Client')
        .mockReturnValue(oauth2Client);

      revokeTokenSpy = oauth2Client.revokeToken as any;

      deleteAccountSpy = jest.spyOn(
        (service as any).accountStorage,
        'deleteByUserId',
      ).mockReturnValue(true);
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('should revoke the Google refresh token successfully', async () => {
      await service.disconnectGoogleAccount(userId);

      expect(decryptSpy).toHaveBeenCalledWith(
        linkedAccount.refreshToken,
      );

      expect(revokeTokenSpy).toHaveBeenCalledWith(
        'decrypted-refresh-token',
      );
    });

    it('should delete the local account after successful revocation', async () => {
      await service.disconnectGoogleAccount(userId);

      expect(deleteAccountSpy).toHaveBeenCalledWith(userId);
    });

    it('should reject when the user has no linked Google account', async () => {
      jest.spyOn(service, 'getLinkedGoogleAccount')
        .mockResolvedValue(undefined);

      await expect(
        service.disconnectGoogleAccount(userId),
      ).rejects.toThrow('No Google account is linked to this user');

      expect(revokeTokenSpy).not.toHaveBeenCalled();
      expect(deleteAccountSpy).not.toHaveBeenCalled();
    });

    it('should preserve the local account if Google token revocation fails', async () => {
      revokeTokenSpy.mockRejectedValue(
        new Error('Google token revocation failed'),
      );

      await expect(
        service.disconnectGoogleAccount(userId),
      ).rejects.toThrow('Google token revocation failed');

      expect(deleteAccountSpy).not.toHaveBeenCalled();
    });
  });
});
