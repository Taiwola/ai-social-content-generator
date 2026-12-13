import { Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import { google } from 'googleapis';
import { CodeChallengeMethod } from 'google-auth-library';
import { GoogleAccountStorage } from './google-account.storage';
import { GoogleAccount } from './entities/google.entity';

@Injectable()
export class GoogleAuthService {
    constructor(
        private readonly accountStorage: GoogleAccountStorage,
    ) { }

    private readonly pendingStates = new Map<
        string,
        { expiresAt: number; codeVerifier: string, userId: string; }
    >();

    private readonly oauth2Client = new google.auth.OAuth2(
        process.env.GOOGLE_CLIENT_ID,
        process.env.GOOGLE_CLIENT_SECRET,
        process.env.GOOGLE_CALLBACK_URL,
    )

    generateAuthUrl(state: string, codeChallenge: string): string {
        return this.oauth2Client.generateAuthUrl({
            access_type: 'offline',
            scope: ['openid', 'email', 'profile'],
            state,
            prompt: 'consent',
            code_challenge: codeChallenge,
            code_challenge_method: CodeChallengeMethod.S256,
        });
    }


    generateState(userId: string): { state: string; codeVerifier: string } {
        const state = randomBytes(32).toString('hex');
        const codeVerifier = randomBytes(32).toString('base64url');

        this.pendingStates.set(state, {
            expiresAt: Date.now() + 10 * 60 * 1000,
            codeVerifier,
            userId
        });

        return { state, codeVerifier };
    }

    validateState(
        state: string,
    ): { valid: boolean; codeVerifier?: string, userId?: string; } {
        const pending = this.pendingStates.get(state);

        if (!pending) {
            return { valid: false };
        }

        this.pendingStates.delete(state);

        if (pending.expiresAt <= Date.now()) {
            return { valid: false };
        }

        return {
            valid: true,
            codeVerifier: pending.codeVerifier,
            userId: pending.userId,
        };
    }

    getGoogleAuthUrl(userId: string): string {
        const { state, codeVerifier } = this.generateState(userId);

        const codeChallenge = this.generateCodeChallenge(codeVerifier);

        return this.generateAuthUrl(state, codeChallenge);
    }


    async exchangeCode(
        code: string,
        codeVerifier: string,
    ) {
        const { tokens } = await this.oauth2Client.getToken({
            code,
            codeVerifier,
        });

        return tokens;
    }

    async getGoogleUser(accessToken: string) {
        this.oauth2Client.setCredentials({
            access_token: accessToken,
        });

        const oauth2 = google.oauth2({
            auth: this.oauth2Client,
            version: 'v2',
        });

        const { data } = await oauth2.userinfo.get();

        return data;
    }

    async verifyIdToken(idToken: string) {
        return this.oauth2Client.verifyIdToken({
            idToken,
            audience: process.env.GOOGLE_CLIENT_ID,
        });
    }

    saveGoogleAccount(
        userId: string,
        googleAccountId: string,
        email: string,
        tokens: {
            access_token?: string | null;
            refresh_token?: string | null;
            expiry_date?: number | null;
            scope?: string | null;
        },
    ): GoogleAccount {
        if (!tokens.access_token) {
            throw new Error('Google access token is missing');
        }

        const existingAccount = this.accountStorage.findByUserId(userId);

        const account: GoogleAccount = {
            userId,
            googleAccountId,
            email,
            accessToken: tokens.access_token,
            refreshToken:
                tokens.refresh_token ?? existingAccount?.refreshToken ?? null,
            expiresAt: tokens.expiry_date
                ? new Date(tokens.expiry_date)
                : null,
            scopes: tokens.scope?.split(' ') ?? [],
        };

        return this.accountStorage.save(account);
    }

    private generateCodeChallenge(verifier: string): string {
        return createHash('sha256')
            .update(verifier)
            .digest('base64url');
    }
}
