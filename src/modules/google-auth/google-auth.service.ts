import {
    BadGatewayException,
    BadRequestException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import { google } from 'googleapis';
import { CodeChallengeMethod } from 'google-auth-library';
import { GoogleAccountStorage } from './google-account.storage';
import { GoogleAccount } from './entities/google.entity';
import { GoogleTokenEncryptionService } from './google-token-encryption.service';
import { RedisService } from '../../services/redis/redis.service';

@Injectable()
export class GoogleAuthService {
    constructor(
        private readonly accountStorage: GoogleAccountStorage,
        private readonly tokenEncryption: GoogleTokenEncryptionService,
        private readonly redisService: RedisService,
    ) { }


    private createOAuth2Client() {
        return new google.auth.OAuth2(
            process.env.GOOGLE_CLIENT_ID,
            process.env.GOOGLE_CLIENT_SECRET,
            process.env.GOOGLE_CALLBACK_URL,
        );
    }

    generateAuthUrl(state: string, codeChallenge: string): string {
        const oauth2Client = this.createOAuth2Client();
        return oauth2Client.generateAuthUrl({
            access_type: 'offline',
            scope: ['openid', 'email', 'profile'],
            state,
            prompt: 'consent',
            code_challenge: codeChallenge,
            code_challenge_method: CodeChallengeMethod.S256,
        });
    }

    async generateState(
        userId: string,
    ): Promise<{ state: string; codeVerifier: string }> {
        const state = randomBytes(32).toString('hex');
        const codeVerifier = randomBytes(32).toString('base64url');

        await this.redisService.set(
            `google:oauth:state:${state}`,
            JSON.stringify({ userId, codeVerifier }),
            600,
        );

        return { state, codeVerifier };
    }

    async validateState(state: string): Promise<{
        valid: boolean;
        codeVerifier?: string;
        userId?: string;
    }> {
        const storedState = await this.redisService.getAndDelete(
            `google:oauth:state:${state}`,
        );

        if (!storedState) {
            return { valid: false };
        }

        try {
            const { userId, codeVerifier } = JSON.parse(storedState);

            if (!userId || !codeVerifier) {
                return { valid: false };
            }

            return { valid: true, userId, codeVerifier };
        } catch {
            return { valid: false };
        }
    }

    async getGoogleAuthUrl(userId: string): Promise<string> {
        const { state, codeVerifier } = await this.generateState(userId);

        const codeChallenge = this.generateCodeChallenge(codeVerifier);

        return this.generateAuthUrl(state, codeChallenge);
    }

    async exchangeCode(
        code: string,
        codeVerifier: string,
    ) {
        const oauth2Client = this.createOAuth2Client();
        const { tokens } = await this.handleGoogleProviderRequest(
            () => oauth2Client.getToken({ code, codeVerifier }),
            'Google authorization code exchange failed',
        );

        return tokens;
    }

    async getGoogleUser(accessToken: string) {
        const oauth2Client = this.createOAuth2Client();
        oauth2Client.setCredentials({
            access_token: accessToken,
        });

        const oauth2 = google.oauth2({
            auth: oauth2Client,
            version: 'v2',
        });

        const { data } = await this.handleGoogleProviderRequest(
            () => oauth2.userinfo.get(),
            'Unable to retrieve Google user information',
        );

        return data;
    }

    async verifyIdToken(idToken: string) {
        const oauth2Client = this.createOAuth2Client();
        return this.handleGoogleProviderRequest(
            () => oauth2Client.verifyIdToken({
                idToken,
                audience: process.env.GOOGLE_CLIENT_ID,
            }),
            'Google identity verification failed',
        );
    }

    async getLinkedGoogleAccount(userId: string): Promise<GoogleAccount | undefined> {
        return this.accountStorage.findByUserId(userId);
    }

    async getDecryptedRefreshToken(userId: string): Promise<string> {
        const account = await this.getLinkedGoogleAccount(userId);

        if (!account) {
            throw new NotFoundException('No Google account is linked to this user');
        }

        if (!account.refreshToken) {
            throw new BadRequestException('Google refresh token is unavailable');
        }

        return this.tokenEncryption.decrypt(account.refreshToken);
    }

    async refreshGoogleAccessToken(userId: string) {
        const oauth2Client = this.createOAuth2Client();
        const refreshToken = await this.getDecryptedRefreshToken(userId);

        oauth2Client.setCredentials({
            refresh_token: refreshToken,
        });

        const { credentials } = await this.handleGoogleProviderRequest(
            () => oauth2Client.refreshAccessToken(),
            'Google access token refresh failed',
        );

        if (!credentials.access_token) {
            throw new BadGatewayException('Google did not return a new access token');
        }

        const account = await this.getLinkedGoogleAccount(userId);

        if (!account) {
            throw new NotFoundException('No Google account is linked to this user');
        }

        await this.saveGoogleAccount(
            userId,
            account.googleAccountId,
            account.email,
            credentials,
        );

        return {
            message: 'Google access token refreshed successfully',
            expiresAt: credentials.expiry_date
                ? new Date(credentials.expiry_date)
                : null,
        };
    }

    async saveGoogleAccount(
        userId: string,
        googleAccountId: string,
        email: string,
        tokens: {
            access_token?: string | null;
            refresh_token?: string | null;
            expiry_date?: number | null;
            scope?: string | null;
        },
    ): Promise<GoogleAccount> {
        if (!tokens.access_token) {
            throw new BadGatewayException('Google access token is missing');
        }

        const existingAccount = await this.accountStorage.findByUserId(userId);

        const account: GoogleAccount = {
            userId,
            googleAccountId,
            email,
            accessToken: this.tokenEncryption.encrypt(tokens.access_token),
            refreshToken: tokens.refresh_token
                ? this.tokenEncryption.encrypt(tokens.refresh_token)
                : existingAccount?.refreshToken ?? null,
            expiresAt: tokens.expiry_date
                ? new Date(tokens.expiry_date)
                : null,
            scopes: tokens.scope?.split(' ') ?? [],
        };

        return this.accountStorage.save(account);
    }

    async disconnectGoogleAccount(userId: string) {
        const oauth2Client = this.createOAuth2Client();
        const account = await this.getLinkedGoogleAccount(userId);

        if (!account) {
            throw new Error('No Google account is linked to this user');
        }

        const token = account.refreshToken
            ? this.tokenEncryption.decrypt(account.refreshToken)
            : this.tokenEncryption.decrypt(account.accessToken);

        await this.handleGoogleProviderRequest(
            () => oauth2Client.revokeToken(token),
            'Google token revocation failed',
        );

        await this.accountStorage.deleteByUserId(userId);

        return {
            message: 'Google account disconnected successfully',
        };
    }

    private async handleGoogleProviderRequest<T>(
        request: () => Promise<T>,
        safeMessage: string,
    ): Promise<T> {
        try {
            return await request();
        } catch {
            throw new BadGatewayException(safeMessage);
        }
    }

    private generateCodeChallenge(verifier: string): string {
        return createHash('sha256')
            .update(verifier)
            .digest('base64url');
    }
}
