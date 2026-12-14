import 'dotenv/config';
import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { GoogleAccountStorage } from './google-account.storage';
import { GoogleAccountEntity } from './entities/google.entity';
import { ConflictException } from '@nestjs/common';

describe('GoogleAccountStorage Integration', () => {
    let storage: GoogleAccountStorage;
    let dataSource: DataSource;
    let testModule: TestingModule;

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
            providers: [GoogleAccountStorage],
        }).compile();

        storage = testModule.get(GoogleAccountStorage);
        dataSource = testModule.get(DataSource);
    });

    afterAll(async () => {
        await testModule.close();
    });

    afterEach(async () => {
        const repository = dataSource.getRepository(GoogleAccountEntity);

        await repository.delete({ userId: 'integration-user-1' });
        await repository.delete({ userId: 'integration-user-2' });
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
});