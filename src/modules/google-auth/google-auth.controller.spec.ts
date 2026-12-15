import { Test, TestingModule } from '@nestjs/testing';
import { GoogleAuthController } from './google-auth.controller';
import { GoogleAuthService } from './google-auth.service';

jest.mock('./google-auth.service', () => ({
  GoogleAuthService: class { },
}));

describe('GoogleAuthController', () => {
  let controller: GoogleAuthController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [GoogleAuthController],
      providers: [
        {
          provide: GoogleAuthService,
          useValue: {
            validateState: jest.fn(),
          },
        },
      ],
    }).compile();

    controller = module.get<GoogleAuthController>(GoogleAuthController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should reject a callback with a missing authorization code', async () => {
    await expect(
      controller.googleCallback(undefined as any, 'valid-state'),
    ).rejects.toThrow('Authorization code is missing');
  });

  it('should reject a callback with a missing state', async () => {
    await expect(
      controller.googleCallback('authorization-code', undefined as any),
    ).rejects.toThrow('OAuth state is missing');
  });


  it('should reject an invalid OAuth state before exchanging the code', async () => {
    const validateState = jest.fn().mockResolvedValue({
      valid: false,
    });

    const exchangeCode = jest.fn();

    (controller as any).googleAuthService.validateState = validateState;
    (controller as any).googleAuthService.exchangeCode = exchangeCode;

    await expect(
      controller.googleCallback('authorization-code', 'invalid-state'),
    ).rejects.toThrow('Invalid or expired OAuth state');

    expect(validateState).toHaveBeenCalledWith('invalid-state');
    expect(exchangeCode).not.toHaveBeenCalled();
  });

  it('should reject an invalid OAuth state before exchanging the code', async () => {
    const validateState = jest.fn().mockResolvedValue({
      valid: false,
    });

    const exchangeCode = jest.fn();

    (controller as any).googleAuthService.validateState = validateState;
    (controller as any).googleAuthService.exchangeCode = exchangeCode;

    await expect(
      controller.googleCallback('authorization-code', 'invalid-state'),
    ).rejects.toThrow('Invalid or expired OAuth state');

    expect(validateState).toHaveBeenCalledWith('invalid-state');
    expect(exchangeCode).not.toHaveBeenCalled();
  });
});
