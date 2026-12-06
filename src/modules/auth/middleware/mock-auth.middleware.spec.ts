import type { NextFunction, Response } from 'express';
import {
  MockAuthMiddleware,
  RequestWithMockUser,
} from './mock-auth.middleware';

describe('MockAuthMiddleware', () => {
  it('attaches the mock user and continues the request', () => {
    const middleware = new MockAuthMiddleware();
    const request = Object.create(null) as RequestWithMockUser;
    const next: NextFunction = jest.fn();

    middleware.use(request, {} as Response, next);

    expect(request.user).toEqual({
      id: 'user-123',
      email: 'user@example.com',
    });
    expect(next).toHaveBeenCalledTimes(1);
  });
});
