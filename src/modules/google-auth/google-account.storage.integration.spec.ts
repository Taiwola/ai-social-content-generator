import 'dotenv/config';
import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { GoogleAccountStorage } from './google-account.storage';
import { GoogleAccountEntity } from './entities/google.entity';
import { ConflictException } from '@nestjs/common';
import { GoogleAuthService } from './google-auth.service';
import { GoogleTokenEncryptionService } from './google-token-encryption.service';
import { RedisService } from '../../services/redis/redis.service';

describe('GoogleAccountStorage Integration', () => {
    let storage: GoogleAccountStorage;
    let dataSource: DataSource;
    let testModule: TestingModule;
    let googleAuthService: GoogleAuthService;

    beforeAll(async () => {
        testModule = await Test.createTestingModule({
            imports: [
                TypeOrmModule.forRoot({
                    type: 'postgres',
                    host: process.env.DB_HOST,
                    port: Number(process.env.DB_PORT ?? 5432),
                    username: process.env.DB_USERNAME,
                    password: process.env.DB_PASSWORD,
                    database: process.env.DB_TEST_DATABASE,
                    entities: [GoogleAccountEntity],
                    synchronize: false,
                }),
                TypeOrmModule.forFeature([GoogleAccountEntity]),
            ],
            providers: [GoogleAccountStorage, GoogleAuthService,
                GoogleTokenEncryptionService,
                {
                    provide: RedisService,
                    useValue: {
                        set: jest.fn(),
                        get: jest.fn(),
                        delete: jest.fn(),
                        exists: jest.fn(),
                        getAndDelete: jest.fn(),
                    },
                },
            ],
        }).compile();

        storage = testModule.get(GoogleAccountStorage);
        dataSource = testModule.get(DataSource);
        googleAuthService = testModule.get(GoogleAuthService);
    });

    afterAll(async () => {
        await testModule.close();
    });

    afterEach(async () => {
        const repository = dataSource.getRepository(GoogleAccountEntity);

        await repository.delete({ userId: 'integration-user-1' });
        await repository.delete({ userId: 'integration-user-2' });
        jest.restoreAllMocks();
    });

    it('should enforce the unique Google account ID constraint in PostgreSQL', async () => {
        const repository = dataSource.getRepository(GoogleAccountEntity);

        const account = {
            userId: 'integration-user-1',
            googleAccountId: 'integration-google-123',
            email: 'first@example.com',
            accessToken: 'encrypted-access-token',
            refreshToken: null,
            expiresAt: null,
            scopes: ['openid', 'email'],
        };

        await repository.save(account);

        await expect(
            repository.save({
                ...account,
                userId: 'integration-user-2',
                email: 'second@example.com',
            }),
        ).rejects.toMatchObject({
            driverError: {
                code: '23505',
            },
        });
    });

    it('should convert a real PostgreSQL duplicate constraint error into ConflictException', async () => {
        const repository = dataSource.getRepository(GoogleAccountEntity);

        const storage = new GoogleAccountStorage(
            repository as Repository<GoogleAccountEntity>,
        );

        const account = {
            googleAccountId: 'integration-google-456',
            email: 'first@example.com',
            accessToken: 'encrypted-access-token',
            refreshToken: null,
            expiresAt: null,
            scopes: ['openid', 'email'],
        };

        const results = await Promise.allSettled([
            storage.save({
                ...account,
                userId: 'integration-user-1',
            }),
            storage.save({
                ...account,
                userId: 'integration-user-2',
            }),
        ]);

        const rejected = results.find(
            (result) => result.status === 'rejected',
        );

        expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
        expect(rejected?.status).toBe('rejected');

        if (rejected?.status === 'rejected') {
            expect(rejected.reason).toBeInstanceOf(ConflictException);
            expect(rejected.reason.getStatus()).toBe(409);
        }
    });

    it('should disconnect a Google account and delete it from PostgreSQL', async () => {
        const repository = dataSource.getRepository(GoogleAccountEntity);

        await repository.save({
            userId: 'integration-user-1',
            googleAccountId: 'integration-google-disconnect',
            email: 'disconnect@example.com',
            accessToken: googleAuthService['tokenEncryption'].encrypt(
                'test-access-token',
            ),
            refreshToken: googleAuthService['tokenEncryption'].encrypt(
                'test-refresh-token',
            ),
            expiresAt: null,
            scopes: ['openid', 'email'],
        });

        const oauth2Client = {
            revokeToken: jest.fn().mockResolvedValue({}),
        };

        jest
            .spyOn(googleAuthService as any, 'createOAuth2Client')
            .mockReturnValue(oauth2Client);

        await googleAuthService.disconnectGoogleAccount('integration-user-1');

        expect(oauth2Client.revokeToken).toHaveBeenCalledWith('test-refresh-token');

        expect(
            await repository.findOne({
                where: { userId: 'integration-user-1' },
            }),
        ).toBeNull();

        oauth2Client.revokeToken.mockRestore();
    });

    it('should preserve the Google account if token revocation fails', async () => {
        const repository = dataSource.getRepository(GoogleAccountEntity);

        await repository.save({
            userId: 'integration-user-1',
            googleAccountId: 'integration-google-revoke-failure',
            email: 'failure@example.com',
            accessToken: (googleAuthService as any).tokenEncryption.encrypt(
                'test-access-token',
            ),
            refreshToken: (googleAuthService as any).tokenEncryption.encrypt(
                'test-refresh-token',
            ),
            expiresAt: null,
            scopes: ['openid', 'email'],
        });
        const oauth2Client = {
            revokeToken: jest.fn().mockRejectedValue(
                new Error('Google revocation failed'),
            ),
        };

        jest
            .spyOn(googleAuthService as any, 'createOAuth2Client')
            .mockReturnValue(oauth2Client);

        await expect(
            googleAuthService.disconnectGoogleAccount('integration-user-1'),
        ).rejects.toThrow();

        const account = await repository.findOne({
            where: { userId: 'integration-user-1' },
        });

        expect(account).not.toBeNull();

    });

    it('should use the access token when no refresh token exists', async () => {
        const repository = dataSource.getRepository(GoogleAccountEntity);

        await repository.save({
            userId: 'integration-user-1',
            googleAccountId: 'integration-google-no-refresh',
            email: 'no-refresh@example.com',
            accessToken: (googleAuthService as any).tokenEncryption.encrypt(
                'test-access-token',
            ),
            refreshToken: null,
            expiresAt: null,
            scopes: ['openid', 'email'],
        });

        const oauth2Client = {
            revokeToken: jest.fn().mockResolvedValue({}),
        };

        jest
            .spyOn(googleAuthService as any, 'createOAuth2Client')
            .mockReturnValue(oauth2Client);

        await googleAuthService.disconnectGoogleAccount('integration-user-1');

        expect(oauth2Client.revokeToken).toHaveBeenCalledWith('test-access-token');

        expect(
            await repository.findOne({
                where: { userId: 'integration-user-1' },
            }),
        ).toBeNull();

    });


    it('should persist refreshed Google credentials in PostgreSQL', async () => {
        const repository = dataSource.getRepository(GoogleAccountEntity);

        await repository.save({
            userId: 'integration-user-1',
            googleAccountId: 'integration-google-refresh',
            email: 'refresh@example.com',
            accessToken: googleAuthService['tokenEncryption'].encrypt(
                'old-access-token',
            ),
            refreshToken: googleAuthService['tokenEncryption'].encrypt(
                'existing-refresh-token',
            ),
            expiresAt: null,
            scopes: ['openid', 'email'],
        });

        const oauth2Client = {
            setCredentials: jest.fn(),
            refreshAccessToken: jest.fn().mockResolvedValue({
                credentials: {
                    access_token: 'new-access-token',
                    expiry_date: Date.now() + 3600000,
                    scope: 'openid email profile',
                },
            }),
        };

        jest
            .spyOn(googleAuthService as any, 'createOAuth2Client')
            .mockReturnValue(oauth2Client);

        const result =
            await googleAuthService.refreshGoogleAccessToken('integration-user-1');

        const savedAccount = await repository.findOne({
            where: { userId: 'integration-user-1' },
        });

        expect(result.message).toBe(
            'Google access token refreshed successfully',
        );

        expect(savedAccount).not.toBeNull();

        expect(
            googleAuthService['tokenEncryption'].decrypt(savedAccount!.accessToken),
        ).toBe('new-access-token');

        expect(
            googleAuthService['tokenEncryption'].decrypt(savedAccount!.refreshToken!),
        ).toBe('existing-refresh-token');

        expect(savedAccount!.scopes).toEqual([
            'openid',
            'email',
            'profile',
        ]);

        jest.restoreAllMocks();
    });

    it('should preserve existing credentials when Google refresh fails', async () => {
        const repository = dataSource.getRepository(GoogleAccountEntity);

        const originalAccessToken = 'old-access-token';
        const originalRefreshToken = 'existing-refresh-token';

        await repository.save({
            userId: 'integration-user-1',
            googleAccountId: 'integration-google-refresh-failure',
            email: 'refresh-failure@example.com',
            accessToken: googleAuthService['tokenEncryption'].encrypt(
                originalAccessToken,
            ),
            refreshToken: googleAuthService['tokenEncryption'].encrypt(
                originalRefreshToken,
            ),
            expiresAt: null,
            scopes: ['openid', 'email'],
        });

        const oauth2Client = {
            setCredentials: jest.fn(),
            refreshAccessToken: jest.fn().mockRejectedValue(
                new Error('Google refresh failed'),
            ),
        };

        jest
            .spyOn(googleAuthService as any, 'createOAuth2Client')
            .mockReturnValue(oauth2Client);

        await expect(
            googleAuthService.refreshGoogleAccessToken('integration-user-1'),
        ).rejects.toThrow('Google refresh failed');

        const savedAccount = await repository.findOne({
            where: { userId: 'integration-user-1' },
        });

        expect(savedAccount).not.toBeNull();

        expect(
            googleAuthService['tokenEncryption'].decrypt(savedAccount!.accessToken),
        ).toBe(originalAccessToken);

        expect(
            googleAuthService['tokenEncryption'].decrypt(savedAccount!.refreshToken!),
        ).toBe(originalRefreshToken);

        jest.restoreAllMocks();
    });

    it('should reject refresh when no refresh token exists', async () => {
        const repository = dataSource.getRepository(GoogleAccountEntity);

        await repository.save({
            userId: 'integration-user-1',
            googleAccountId: 'integration-google-no-refresh-token',
            email: 'no-refresh@example.com',
            accessToken: googleAuthService['tokenEncryption'].encrypt(
                'existing-access-token',
            ),
            refreshToken: null,
            expiresAt: null,
            scopes: ['openid', 'email'],
        });

        await expect(
            googleAuthService.refreshGoogleAccessToken('integration-user-1'),
        ).rejects.toThrow('Google refresh token is unavailable');

        const savedAccount = await repository.findOne({
            where: { userId: 'integration-user-1' },
        });

        expect(savedAccount).not.toBeNull();

        expect(
            googleAuthService['tokenEncryption'].decrypt(savedAccount!.accessToken),
        ).toBe('existing-access-token');
    });

    it('should reject refresh when no Google account is linked', async () => {
        await expect(
            googleAuthService.refreshGoogleAccessToken('integration-user-1'),
        ).rejects.toThrow('No Google account is linked to this user');
    });
});