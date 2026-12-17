import { Injectable, NestMiddleware } from '@nestjs/common';
import passport from 'passport';
import type { NextFunction, Request, Response } from 'express';
import { authContext } from '../context/auth.context';

@Injectable()
export class JwtAuthMiddleware implements NestMiddleware {
    use(
        request: Request,
        response: Response,
        next: NextFunction,
    ): void {
        passport.authenticate(
            'jwt',
            { session: false },
            (error: unknown, user: Express.User | false | null) => {
                if (error) {
                    return next(error);
                }

                if (!user) {
                    response.status(401).json({
                        statusCode: 401,
                        message: 'Unauthorized',
                    });
                    return;
                }
                request.user = user;

                authContext.run(
                    {
                        userId: (user as { id: string }).id,
                        email: (user as { email: string }).email,
                    },
                    next,
                );
            },
        )(request, response, next);
    }
}