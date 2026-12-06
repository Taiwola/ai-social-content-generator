import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from '../auth.service';

export interface AuthenticatedRequest extends Request {
  auth?: {
    userId: string;
    clientId: string;
    scope: string[];
  };
}

@Injectable()
export class AccessTokenGuard implements CanActivate {
  constructor(private readonly authService: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authorization = request.headers.authorization;
    const match =
      typeof authorization === 'string'
        ? /^Bearer\s+([^\s]+)$/i.exec(authorization.trim())
        : null;

    if (!match) {
      throw new UnauthorizedException('Missing or malformed Bearer token');
    }

    let identity: Awaited<ReturnType<AuthService['validateAccessToken']>>;
    try {
      identity = await this.authService.validateAccessToken(match[1]);
    } catch (error) {
      if (error instanceof BadRequestException) {
        throw new UnauthorizedException('Invalid access token');
      }

      throw error;
    }

    request.auth = {
      userId: identity.user_id,
      clientId: identity.client_id,
      scope: identity.scope,
    };

    return true;
  }
}
