import { Test, TestingModule } from '@nestjs/testing';
import { GoogleAuthController } from './google-auth.controller';
import { GoogleAuthService } from './google-auth.service';

jest.mock('./google-auth.service', () => ({
  GoogleAuthService: class {},
}));

describe('GoogleAuthController', () => {
  let controller: GoogleAuthController;
  let googleAuthService: {
    validateState: jest.Mock;
    exchangeCode: jest.Mock;
    verifyIdToken: jest.Mock;
    saveGoogleAccount: jest.Mock;
    refreshGoogleAccessToken: jest.Mock;
  };

  beforeEach(async () => {
    googleAuthService = {
      validateState: jest.fn(),
      exchangeCode: jest.fn(),
      verifyIdToken: jest.fn(),
      saveGoogleAccount: jest.fn(),
      refreshGoogleAccessToken: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [GoogleAuthController],
      providers: [
        {
          provide: GoogleAuthService,
          useValue: googleAuthService,
        },
      ],
    }).compile();

    controller = module.get<GoogleAuthController>(GoogleAuthController);
  });

  it('should refresh the Google access token for the authenticated user', async () => {
    const refreshResult = {
      message: 'Google access token refreshed successfully',
      expiresAt: new Date('2026-12-15T17:00:00.000Z'),
    };
    googleAuthService.refreshGoogleAccessToken.mockResolvedValue(refreshResult);

    const result = await controller.refreshGoogleToken({
      user: { id: 'user-123' },
    } as any);

    expect(googleAuthService.refreshGoogleAccessToken).toHaveBeenCalledWith(
      'user-123',
    );
    expect(result).toEqual(refreshResult);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should reject a callback with a missing authorization code', async () => {
    await expect(
      controller.googleCallback(undefined as any, 'valid-state'),
    ).rejects.toThrow('Authorization code is missing');

    expect(googleAuthService.validateState).not.toHaveBeenCalled();
  });

  it('should reject a callback with a missing state', async () => {
    await expect(
      controller.googleCallback('authorization-code', undefined as any),
    ).rejects.toThrow('OAuth state is missing');

    expect(googleAuthService.validateState).not.toHaveBeenCalled();
  });

  it('should reject an invalid OAuth state before exchanging the code', async () => {
    googleAuthService.validateState.mockResolvedValue({ valid: false });

    await expect(
      controller.googleCallback('authorization-code', 'invalid-state'),
    ).rejects.toThrow('Invalid or expired OAuth state');

    expect(googleAuthService.validateState).toHaveBeenCalledWith('invalid-state');
    expect(googleAuthService.exchangeCode).not.toHaveBeenCalled();
  });

  it('should exchange the code and link the Google account when the callback is valid', async () => {
    const stateResult = {
      valid: true,
      userId: 'user-123',
      codeVerifier: 'test-code-verifier',
    };
    const tokens = {
      access_token: 'google-access-token',
      id_token: 'google-id-token',
    };
    const googleIdentity = {
      sub: 'google-account-123',
      email: 'user@example.com',
      email_verified: true,
    };
    const savedAccount = {
      googleAccountId: 'google-account-123',
      email: 'user@example.com',
    };

    googleAuthService.validateState.mockResolvedValue(stateResult);
    googleAuthService.exchangeCode.mockResolvedValue(tokens);
    googleAuthService.verifyIdToken.mockResolvedValue({
      getPayload: () => googleIdentity,
    });
    googleAuthService.saveGoogleAccount.mockResolvedValue(savedAccount);

    const result = await controller.googleCallback(
      'authorization-code',
      'valid-state',
    );

    expect(googleAuthService.validateState).toHaveBeenCalledWith('valid-state');
    expect(googleAuthService.exchangeCode).toHaveBeenCalledWith(
      'authorization-code',
      'test-code-verifier',
    );
    expect(googleAuthService.verifyIdToken).toHaveBeenCalledWith('google-id-token');
    expect(googleAuthService.saveGoogleAccount).toHaveBeenCalledWith(
      'user-123',
      'google-account-123',
      'user@example.com',
      tokens,
    );
    expect(result).toEqual({
      message: 'Google account linked successfully',
      googleAccount: {
        id: 'google-account-123',
        email: 'user@example.com',
      },
    });
  });

  it('should reject an unverified Google email without saving the account', async () => {
    googleAuthService.validateState.mockResolvedValue({
      valid: true,
      userId: 'user-123',
      codeVerifier: 'test-code-verifier',
    });
    googleAuthService.exchangeCode.mockResolvedValue({
      access_token: 'google-access-token',
      id_token: 'google-id-token',
    });
    googleAuthService.verifyIdToken.mockResolvedValue({
      getPayload: () => ({
        sub: 'google-account-123',
        email: 'user@example.com',
        email_verified: false,
      }),
    });

    await expect(
      controller.googleCallback('authorization-code', 'valid-state'),
    ).rejects.toThrow('Google identity verification failed');

    expect(googleAuthService.saveGoogleAccount).not.toHaveBeenCalled();
  });

  it('should reject a Google identity without a subject ID without saving the account', async () => {
    googleAuthService.validateState.mockResolvedValue({
      valid: true,
      userId: 'user-123',
      codeVerifier: 'test-code-verifier',
    });
    googleAuthService.exchangeCode.mockResolvedValue({
      access_token: 'google-access-token',
      id_token: 'google-id-token',
    });
    googleAuthService.verifyIdToken.mockResolvedValue({
      getPayload: () => ({
        email: 'user@example.com',
        email_verified: true,
      }),
    });

    await expect(
      controller.googleCallback('authorization-code', 'valid-state'),
    ).rejects.toThrow('Google identity verification failed');

    expect(googleAuthService.saveGoogleAccount).not.toHaveBeenCalled();
  });
  it('should reject a Google identity without an email address without saving the account', async () => {
    googleAuthService.validateState.mockResolvedValue({
      valid: true,
      userId: 'user-123',
      codeVerifier: 'test-code-verifier',
    });
    googleAuthService.exchangeCode.mockResolvedValue({
      access_token: 'google-access-token',
      id_token: 'google-id-token',
    });
    googleAuthService.verifyIdToken.mockResolvedValue({
      getPayload: () => ({
        sub: 'google-account-123',
        email_verified: true,
      }),
    });

    await expect(
      controller.googleCallback('authorization-code', 'valid-state'),
    ).rejects.toThrow('Google identity verification failed');

    expect(googleAuthService.saveGoogleAccount).not.toHaveBeenCalled();
  });
});
