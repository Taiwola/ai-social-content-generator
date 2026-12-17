import {
    Injectable,
    NestMiddleware,
    BadRequestException,
} from '@nestjs/common';
import passport from 'passport';
import type { NextFunction, Request, Response } from 'express';
import { authContext } from '../context/auth.context';
import { AuthService } from '../auth.service';
import { UsersService } from '../../users/users.service';


@Injectable()
export class JwtAuthMiddleware implements NestMiddleware {
    constructor(
        private readonly authService: AuthService,
        private readonly usersService: UsersService,
    ) { }

    use(
        request: Request,
        response: Response,
        next: NextFunction,
    ): void {
        const authorization = request.headers.authorization;

        const match =
            typeof authorization === 'string'
                ? /^Bearer\s+([^\s]+)$/i.exec(authorization.trim())
                : null;

        if (!match) {
            response.status(401).json({
                statusCode: 401,
                message: 'Missing or malformed Bearer token',
            });
            return;
        }

        const accessToken = match[1];

        passport.authenticate(
            'jwt',
            { session: false },
            async (error: unknown, user: Express.User | false | null) => {
                if (error) {
                    return next(error);
                }

                if (user) {
                    request.user = user;

                    const authenticatedUser = user as {
                        id: string;
                        email: string;
                    };

                    authContext.run(
                        {
                            userId: authenticatedUser.id,
                            email: authenticatedUser.email,
                        },
                        next,
                    );

                    return;
                }

                try {
                    const identity =
                        await this.authService.validateAccessToken(accessToken);

                    const user = await this.usersService.findById(identity.user_id);

                    if (!user) {
                        response.status(401).json({
                            statusCode: 401,
                            message: 'Unauthorized',
                        });
                        return;
                    }

                    authContext.run(
                        {
                            userId: user.id,
                            email: user.email,
                            clientId: identity.client_id,
                            scope: identity.scope,
                        },
                        next,
                    );
                } catch (error) {
                    if (error instanceof BadRequestException) {
                        response.status(401).json({
                            statusCode: 401,
                            message: 'Unauthorized',
                        });
                        return;
                    }

                    next(error);
                }
            },
        )(request, response, next);
    }
}