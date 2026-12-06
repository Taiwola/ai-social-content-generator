import { Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

export interface MockAuthUser {
  id: string;
  email: string;
}

export type RequestWithMockUser = Request & { user?: MockAuthUser };

const mockUser: Readonly<MockAuthUser> = Object.freeze({
  id: 'user-123',
  email: 'user@example.com',
});

@Injectable()
export class MockAuthMiddleware
  implements NestMiddleware<RequestWithMockUser, Response>
{
  use(
    request: RequestWithMockUser,
    _response: Response,
    next: NextFunction,
  ): void {
    request.user = { ...mockUser };
    next();
  }
}