import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host';
import { AuthService } from '../auth.service';
import { AccessTokenGuard, AuthenticatedRequest } from './access-token.guard';

describe('AccessTokenGuard', () => {
  let guard: AccessTokenGuard;
  let module: TestingModule;
  let validateAccessToken: jest.Mock;

  beforeEach(async () => {
    validateAccessToken = jest.fn().mockResolvedValue({
      client_id: 'client-123',
      user_id: 'user-123',
      scope: ['read', 'profile'],
    });

    module = await Test.createTestingModule({
      providers: [
        AccessTokenGuard,
        {
          provide: AuthService,
          useValue: { validateAccessToken },
        },
      ],
    }).compile();

    guard = module.get(AccessTokenGuard);
  });

  afterEach(async () => {
    await module.close();
  });

  it('validates a Bearer token and attaches its identity to the request', async () => {
    const request = createRequest('bEaReR access-token');

    await expect(
      guard.canActivate(new ExecutionContextHost([request])),
    ).resolves.toBe(true);

    expect(validateAccessToken).toHaveBeenCalledWith('access-token');
    expect(request.auth).toEqual({
      userId: 'user-123',
      clientId: 'client-123',
      scope: ['read', 'profile'],
    });
  });

  it.each([
    ['missing', undefined],
    ['wrong scheme', 'Basic access-token'],
    ['missing token', 'Bearer'],
    ['extra fields', 'Bearer access-token extra'],
  ])('rejects a %s Authorization header', async (_label, authorization) => {
    const request = createRequest(authorization);

    await expect(
      guard.canActivate(new ExecutionContextHost([request])),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(validateAccessToken).not.toHaveBeenCalled();
  });

  it('rejects invalid tokens with UnauthorizedException', async () => {
    validateAccessToken.mockRejectedValueOnce(
      new BadRequestException('Access token is invalid'),
    );
    const request = createRequest('Bearer invalid-token');

    await expect(
      guard.canActivate(new ExecutionContextHost([request])),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});

function createRequest(
  authorization: string | undefined,
): AuthenticatedRequest {
  return {
    headers: authorization ? { authorization } : {},
  } as AuthenticatedRequest;
}
