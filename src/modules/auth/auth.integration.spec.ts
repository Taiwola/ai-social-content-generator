import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { join } from 'node:path';
import { unlink } from 'node:fs/promises';

import { AuthModule } from './auth.module';
import {
    REFRESH_TOKEN_STORAGE_PATH,
} from '../../services/jsonStorageService/jsonStorage.module';
import { createHash } from 'node:crypto';
import { AuthService } from './auth.service';
import { OAuthClientService } from '../oauth-client/oauth-client.service';
import { REFRESH_TOKEN_STORAGE } from '../../services/jsonStorageService/refresh-token-storage.interface';
import type { RefreshTokenStorage } from '../../services/jsonStorageService/refresh-token-storage.interface';
import { ServicesModule } from '../../services/services.module';
import {
    ACCESS_TOKEN_STORAGE,
} from '../../services/jsonStorageService/access-token-storage.interface';
import { ConfigModule } from '@nestjs/config';
import redisConfig from '../../config/redis.config';
import databaseConfig from '../../config/database.config';

import type {
    AccessTokenStorage,
} from '../../services/jsonStorageService/access-token-storage.interface';
import { ACCESS_TOKEN_STORAGE_PATH } from '../../services/jsonStorageService/jsonStorage.module';

describe('Auth integration environment', () => {
    let app: INestApplication;
    let testingModule: TestingModule;

    let authService: AuthService;
    let oauthClientService: OAuthClientService;
    let refreshTokenStorage: RefreshTokenStorage;

    let clientId: string;
    let rawRefreshToken: string;

    let accessTokenStorage: AccessTokenStorage;

    const testStoragePath = join(
        process.cwd(),
        '.temp',
        'refresh-tokens.integration-test.json',
    );

    const testAccessTokenStoragePath = join(
        process.cwd(),
        '.temp',
        'access-tokens.integration-test.json',
    );

    beforeAll(async () => {
        const moduleBuilder = Test.createTestingModule({
            imports: [
                ConfigModule.forRoot({
                    isGlobal: true,
                    envFilePath: '.env',
                    load: [databaseConfig, redisConfig],
                }),
                AuthModule,
                ServicesModule,
            ],
        });

        testingModule = await moduleBuilder
            .overrideProvider(REFRESH_TOKEN_STORAGE_PATH)
            .useValue(testStoragePath)
            .overrideProvider(ACCESS_TOKEN_STORAGE_PATH)
            .useValue(testAccessTokenStoragePath)
            .compile();



        app = testingModule.createNestApplication();

        app.useGlobalPipes(
            new ValidationPipe({
                whitelist: true,
                forbidNonWhitelisted: true,
                transform: true,
            }),
        );

        await app.init();

        authService = testingModule.get(AuthService);
        oauthClientService = testingModule.get(OAuthClientService);
        refreshTokenStorage = testingModule.get(REFRESH_TOKEN_STORAGE);
        accessTokenStorage = testingModule.get(ACCESS_TOKEN_STORAGE);
    });

    beforeEach(async () => {
        const client = await oauthClientService.create({
            client_name: 'Integration Test Client',
            client_type: 'public',
            redirect_uris: ['http://localhost/callback'],
            allowed_scopes: ['profile:read'],
        });

        clientId = client.client_id;

        const tokens = await authService.refreshToken(
            clientId,
            'integration-test-user',
            ['profile:read'],
        );

        rawRefreshToken = tokens.refresh_token;
    });

    afterAll(async () => {
        await app.close();
        await unlink(testStoragePath).catch(() => undefined);
        await unlink(testAccessTokenStoragePath).catch(() => undefined);
    });


    it('should revoke a persisted refresh token through the HTTP endpoint', async () => {
        const tokenHash = createHash('sha256')
            .update(rawRefreshToken)
            .digest('hex');

        await request(app.getHttpServer())
            .post('/auth/oauth/revoke-refresh')
            .send({
                refresh_token: rawRefreshToken,
                client_id: clientId,
            })
            .expect(200);

        const storedToken =
            await refreshTokenStorage.findRefreshTokenByHash(tokenHash);

        expect(storedToken).not.toBeNull();
        expect(storedToken?.revoked_at).not.toBeNull();
        expect(storedToken?.client_id).toBe(clientId);
    });


    it('should allow repeated revocation of the same refresh token', async () => {
        await request(app.getHttpServer())
            .post('/auth/oauth/revoke-refresh')
            .send({
                refresh_token: rawRefreshToken,
                client_id: clientId,
            })
            .expect(200);

        await request(app.getHttpServer())
            .post('/auth/oauth/revoke-refresh')
            .send({
                refresh_token: rawRefreshToken,
                client_id: clientId,
            })
            .expect(200);

        const tokenHash = createHash('sha256')
            .update(rawRefreshToken)
            .digest('hex');

        const storedToken =
            await refreshTokenStorage.findRefreshTokenByHash(tokenHash);

        expect(storedToken?.revoked_at).not.toBeNull();
    });

    it('should reject revocation from an unknown client', async () => {
        await request(app.getHttpServer())
            .post('/auth/oauth/revoke-refresh')
            .send({
                refresh_token: rawRefreshToken,
                client_id: 'unknown-client-id',
            })
            .expect(400);

        const tokenHash = createHash('sha256')
            .update(rawRefreshToken)
            .digest('hex');

        const storedToken =
            await refreshTokenStorage.findRefreshTokenByHash(tokenHash);

        expect(storedToken?.revoked_at).toBeNull();
    });

    it('should not allow one client to revoke another client refresh token', async () => {
        const anotherClient = await oauthClientService.create({
            client_name: 'Another Integration Client',
            client_type: 'public',
            redirect_uris: ['http://localhost/another-callback'],
            allowed_scopes: ['profile:read'],
        });

        await request(app.getHttpServer())
            .post('/auth/oauth/revoke-refresh')
            .send({
                refresh_token: rawRefreshToken,
                client_id: anotherClient.client_id,
            })
            .expect(200);

        const tokenHash = createHash('sha256')
            .update(rawRefreshToken)
            .digest('hex');

        const storedToken =
            await refreshTokenStorage.findRefreshTokenByHash(tokenHash);

        expect(storedToken?.revoked_at).toBeNull();
    });

    it('should reject a request with unexpected properties', async () => {
        await request(app.getHttpServer())
            .post('/auth/oauth/revoke-refresh')
            .send({
                refresh_token: rawRefreshToken,
                client_id: clientId,
                user_id: 'integration-test-user',
            })
            .expect(400);

        const tokenHash = createHash('sha256')
            .update(rawRefreshToken)
            .digest('hex');

        const storedToken =
            await refreshTokenStorage.findRefreshTokenByHash(tokenHash);

        expect(storedToken?.revoked_at).toBeNull();
    });

    it('should successfully rotate a refresh token through the HTTP endpoint', async () => {
        const originalTokenHash = createHash('sha256')
            .update(rawRefreshToken)
            .digest('hex');

        const response = await request(app.getHttpServer())
            .post('/auth/oauth/token')
            .send({
                grant_type: 'refresh_token',
                client_id: clientId,
                refresh_token: rawRefreshToken,
            })
            .expect(201);

        expect(response.body.access_token).toBeDefined();
        expect(response.body.refresh_token).toBeDefined();
        expect(response.body.refresh_token).not.toBe(rawRefreshToken);

        const originalToken =
            await refreshTokenStorage.findRefreshTokenByHash(originalTokenHash);

        expect(originalToken?.revoked_at).not.toBeNull();
        expect(originalToken?.replaced_by).not.toBeNull();

        const replacementTokenHash = createHash('sha256')
            .update(response.body.refresh_token)
            .digest('hex');

        const replacementToken =
            await refreshTokenStorage.findRefreshTokenByHash(replacementTokenHash);

        expect(replacementToken).not.toBeNull();
        expect(replacementToken?.revoked_at).toBeNull();
        expect(replacementToken?.client_id).toBe(clientId);
    });

    it('should detect refresh token reuse and revoke the entire token family', async () => {
        const originalTokenHash = createHash('sha256')
            .update(rawRefreshToken)
            .digest('hex');

        const rotationResponse = await request(app.getHttpServer())
            .post('/auth/oauth/token')
            .send({
                grant_type: 'refresh_token',
                client_id: clientId,
                refresh_token: rawRefreshToken,
            })
            .expect(201);

        const replacementToken = rotationResponse.body.refresh_token;

        await request(app.getHttpServer())
            .post('/auth/oauth/token')
            .send({
                grant_type: 'refresh_token',
                client_id: clientId,
                refresh_token: rawRefreshToken,
            })
            .expect(400);

        const replacementTokenHash = createHash('sha256')
            .update(replacementToken)
            .digest('hex');

        const originalRecord =
            await refreshTokenStorage.findRefreshTokenByHash(originalTokenHash);

        const replacementRecord =
            await refreshTokenStorage.findRefreshTokenByHash(replacementTokenHash);

        expect(originalRecord?.revoked_at).not.toBeNull();
        expect(replacementRecord?.revoked_at).not.toBeNull();
    });

    it('should reject an expired refresh token', async () => {
        const tokenHash = createHash('sha256')
            .update(rawRefreshToken)
            .digest('hex');

        await refreshTokenStorage.updateRefreshTokens((records) => {
            const token = records.find(
                (record) => record.token_hash === tokenHash,
            );

            if (token) {
                token.expires_at = new Date(Date.now() - 1000).toISOString();
            }
        });

        await request(app.getHttpServer())
            .post('/auth/oauth/token')
            .send({
                grant_type: 'refresh_token',
                client_id: clientId,
                refresh_token: rawRefreshToken,
            })
            .expect(400);

        const storedToken =
            await refreshTokenStorage.findRefreshTokenByHash(tokenHash);

        expect(storedToken?.revoked_at).toBeNull();
    });

    it('should reject refresh token rotation by another client', async () => {
        const anotherClient = await oauthClientService.create({
            client_name: 'Another Integration Client',
            client_type: 'public',
            redirect_uris: ['http://localhost/another-callback'],
            allowed_scopes: ['profile:read'],
        });

        const tokenHash = createHash('sha256')
            .update(rawRefreshToken)
            .digest('hex');

        await request(app.getHttpServer())
            .post('/auth/oauth/token')
            .send({
                grant_type: 'refresh_token',
                client_id: anotherClient.client_id,
                refresh_token: rawRefreshToken,
            })
            .expect(400);

        const storedToken =
            await refreshTokenStorage.findRefreshTokenByHash(tokenHash);

        expect(storedToken?.revoked_at).toBeNull();
        expect(storedToken?.replaced_by).toBeNull();
    });

    it('should reject an unknown refresh token', async () => {
        const unknownToken = 'unknown-refresh-token';

        await request(app.getHttpServer())
            .post('/auth/oauth/token')
            .send({
                grant_type: 'refresh_token',
                client_id: clientId,
                refresh_token: unknownToken,
            })
            .expect(400);
    });


    it('should authenticate a request using a valid access token', async () => {
        const token = await authService.createAccessToken({
            client_id: clientId,
            user_id: 'integration-test-user',
            scope: ['profile:read'],
        });

        const response = await request(app.getHttpServer())
            .get('/auth/oauth/me')
            .set('Authorization', `Bearer ${token.access_token}`)
            .expect(200);

        expect(response.body).toEqual({
            userId: 'integration-test-user',
            clientId,
            scope: ['profile:read'],
        });
    });

    it('should reject a request without an access token', async () => {
        await request(app.getHttpServer())
            .get('/auth/oauth/me')
            .expect(401);
    });

    it('should reject a malformed Bearer token', async () => {
        await request(app.getHttpServer())
            .get('/auth/oauth/me')
            .set('Authorization', 'Bearer')
            .expect(401);
    });

    it('should reject an unknown access token', async () => {
        await request(app.getHttpServer())
            .get('/auth/oauth/me')
            .set('Authorization', 'Bearer unknown-access-token')
            .expect(401);
    });


    it('should reject an expired access token', async () => {
        const token = await authService.createAccessToken({
            client_id: clientId,
            user_id: 'integration-test-user',
            scope: ['profile:read'],
        });

        const tokenHash = createHash('sha256')
            .update(token.access_token)
            .digest('hex');

        await accessTokenStorage.updateAccessTokens((records) => {
            const storedToken = records.find(
                (record) => record.token_hash === tokenHash,
            );

            if (storedToken) {
                storedToken.expires_at = new Date(Date.now() - 1000).toISOString();
            }
        });

        await request(app.getHttpServer())
            .get('/auth/oauth/me')
            .set('Authorization', `Bearer ${token.access_token}`)
            .expect(401);
    });


    it('should reject a revoked access token', async () => {
        const token = await authService.createAccessToken({
            client_id: clientId,
            user_id: 'integration-test-user',
            scope: ['profile:read'],
        });

        await authService.revokeAccessToken(token.access_token, clientId);

        await request(app.getHttpServer())
            .get('/auth/oauth/me')
            .set('Authorization', `Bearer ${token.access_token}`)
            .expect(401);
    });


    it('should reject an access token without the required scope', async () => {
        const token = await authService.createAccessToken({
            client_id: clientId,
            user_id: 'integration-test-user',
            scope: [],
        });

        await request(app.getHttpServer())
            .get('/auth/oauth/me')
            .set('Authorization', `Bearer ${token.access_token}`)
            .expect(403);
    });

    it('should revoke an access token through the HTTP endpoint', async () => {
        const token = await authService.createAccessToken({
            client_id: clientId,
            user_id: 'integration-test-user',
            scope: ['profile:read'],
        });

        const tokenHash = createHash('sha256')
            .update(token.access_token)
            .digest('hex');

        await request(app.getHttpServer())
            .post('/auth/oauth/revoke')
            .send({
                access_token: token.access_token,
                client_id: clientId,
            })
            .expect(200);

        const storedToken =
            await accessTokenStorage.findAccessTokenByHash(tokenHash);

        expect(storedToken).not.toBeNull();
        expect(storedToken?.revoked_at).not.toBeNull();
    });


    it('should allow repeated revocation of the same access token', async () => {
        const token = await authService.createAccessToken({
            client_id: clientId,
            user_id: 'integration-test-user',
            scope: ['profile:read'],
        });

        const payload = {
            access_token: token.access_token,
            client_id: clientId,
        };

        await request(app.getHttpServer())
            .post('/auth/oauth/revoke')
            .send(payload)
            .expect(200);

        await request(app.getHttpServer())
            .post('/auth/oauth/revoke')
            .send(payload)
            .expect(200);

        const tokenHash = createHash('sha256')
            .update(token.access_token)
            .digest('hex');

        const storedToken =
            await accessTokenStorage.findAccessTokenByHash(tokenHash);

        expect(storedToken?.revoked_at).not.toBeNull();
    });


    it('should not allow one client to revoke another client access token', async () => {
        const anotherClient = await oauthClientService.create({
            client_name: 'Another Integration Client',
            client_type: 'public',
            redirect_uris: ['http://localhost/another-callback'],
            allowed_scopes: ['profile:read'],
        });

        const token = await authService.createAccessToken({
            client_id: clientId,
            user_id: 'integration-test-user',
            scope: ['profile:read'],
        });

        await request(app.getHttpServer())
            .post('/auth/oauth/revoke')
            .send({
                access_token: token.access_token,
                client_id: anotherClient.client_id,
            })
            .expect(200);

        const tokenHash = createHash('sha256')
            .update(token.access_token)
            .digest('hex');

        const storedToken =
            await accessTokenStorage.findAccessTokenByHash(tokenHash);

        expect(storedToken?.revoked_at).toBeNull();
    });

    it('should reject access-token revocation with unexpected properties', async () => {
        const token = await authService.createAccessToken({
            client_id: clientId,
            user_id: 'integration-test-user',
            scope: ['profile:read'],
        });

        await request(app.getHttpServer())
            .post('/auth/oauth/revoke')
            .send({
                access_token: token.access_token,
                client_id: clientId,
                user_id: 'integration-test-user',
            })
            .expect(400);
    });


    it('should allow an access token with profile:write scope to update the profile', async () => {
        const token = await authService.createAccessToken({
            client_id: clientId,
            user_id: 'integration-test-user',
            scope: ['profile:write'],
        });

        const response = await request(app.getHttpServer())
            .patch('/auth/oauth/me')
            .set('Authorization', `Bearer ${token.access_token}`)
            .expect(200);

        expect(response.body).toEqual({
            message: 'Profile update permission granted',
            userId: 'integration-test-user',
        });
    });

    it('should reject an access token with profile:read scope on the profile update route', async () => {
        const token = await authService.createAccessToken({
            client_id: clientId,
            user_id: 'integration-test-user',
            scope: ['profile:read'],
        });

        await request(app.getHttpServer())
            .patch('/auth/oauth/me')
            .set('Authorization', `Bearer ${token.access_token}`)
            .expect(403);
    });


    it('should reject a refresh token with an invalid expiry timestamp', async () => {
        const tokenHash = createHash('sha256')
            .update(rawRefreshToken)
            .digest('hex');

        await refreshTokenStorage.updateRefreshTokens((records) => {
            const token = records.find(
                (record) => record.token_hash === tokenHash,
            );

            if (token) {
                token.expires_at = 'invalid-date';
            }
        });

        await request(app.getHttpServer())
            .post('/auth/oauth/token')
            .send({
                grant_type: 'refresh_token',
                client_id: clientId,
                refresh_token: rawRefreshToken,
            })
            .expect(400);

        const storedToken =
            await refreshTokenStorage.findRefreshTokenByHash(tokenHash);

        expect(storedToken?.revoked_at).toBeNull();
    });


});
