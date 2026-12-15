import { BadRequestException, Controller, Delete, Get, Query, Req, Res } from '@nestjs/common';
import { GoogleAuthService } from './google-auth.service';
import type { Response, Request } from 'express';
import type { RequestWithMockUser } from '../auth/middleware/mock-auth.middleware';

@Controller('auth')
export class GoogleAuthController {

    constructor(
        private googleAuthService: GoogleAuthService
    ) { }


    @Get('google')
    async connectGoogle(
        @Req() req: RequestWithMockUser,
        @Res() res: Response,
    ) {
        const authUrl = await this.googleAuthService.getGoogleAuthUrl(
            req.user!.id,
        );

        return res.redirect(authUrl);
    }

    @Get('google/callback')
    async googleCallback(
        @Query('code') code: string,
        @Query('state') state: string,
    ) {
        const stateResult = await this.googleAuthService.validateState(state);

        if (
            !stateResult.valid ||
            !stateResult.codeVerifier ||
            !stateResult.userId
        ) {
            throw new BadRequestException('Invalid or expired OAuth state');
        }

        if (!code) {
            throw new BadRequestException('Authorization code is missing');
        }

        const tokens = await this.googleAuthService.exchangeCode(
            code,
            stateResult.codeVerifier,
        );

        if (!tokens.access_token) {
            throw new BadRequestException('Google access token was not returned');
        }

        if (!tokens.id_token) {
            throw new BadRequestException('Google ID token is missing');
        }

        const ticket = await this.googleAuthService.verifyIdToken(
            tokens.id_token,
        );

        const googleIdentity = ticket.getPayload();

        if (!googleIdentity?.sub || !googleIdentity.email_verified) {
            throw new BadRequestException('Google identity verification failed');
        }

        const googleAccountId = googleIdentity.sub;

        const googleUser = await this.googleAuthService.getGoogleUser(
            tokens.access_token,
        );

        const savedAccount = await this.googleAuthService.saveGoogleAccount(
            stateResult.userId,
            googleAccountId,
            googleIdentity.email!,
            tokens,
        );

        return {
            message: 'Google account linked successfully',
            googleAccount: {
                id: savedAccount.googleAccountId,
                email: savedAccount.email,
            },
        };
    }


    @Get('google/refresh')
    async refreshGoogleToken(@Req() req: RequestWithMockUser) {
        return this.googleAuthService.refreshGoogleAccessToken(req.user!.id);
    }


    @Delete('google/disconnect')
    async disconnectGoogle(@Req() req: RequestWithMockUser) {
        return this.googleAuthService.disconnectGoogleAccount(req.user!.id);
    }
}
