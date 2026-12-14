
import { ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';
import { GoogleAccount, GoogleAccountEntity } from './entities/google.entity';

@Injectable()
export class GoogleAccountStorage {
    constructor(
        @InjectRepository(GoogleAccountEntity)
        private readonly repository: Repository<GoogleAccountEntity>,
    ) { }

    async save(account: GoogleAccount): Promise<GoogleAccount> {
        const existingAccount = await this.findByGoogleAccountId(
            account.googleAccountId,
        );

        if (
            existingAccount &&
            existingAccount.userId !== account.userId
        ) {
            throw new ConflictException(
                'This Google account is already linked to another user',
            );
        }

        const userAccount = await this.findByUserId(account.userId);

        if (
            userAccount &&
            userAccount.googleAccountId !== account.googleAccountId
        ) {
            throw new ConflictException(
                'This user already has a linked Google account',
            );
        }

        try {
            return await this.repository.save(account);
        } catch (error) {
            if (error instanceof QueryFailedError) {
                const databaseError = error.driverError as {
                    code?: string;
                };

                if (databaseError.code === '23505') {
                    throw new ConflictException(
                        'This Google account or user is already linked',
                    );
                }
            }

            throw error;
        }
    }

    async findByUserId(
        userId: string,
    ): Promise<GoogleAccount | undefined> {
        return (
            (await this.repository.findOne({ where: { userId } })) ??
            undefined
        );
    }

    async findByGoogleAccountId(
        googleAccountId: string,
    ): Promise<GoogleAccount | undefined> {
        return (
            (await this.repository.findOne({ where: { googleAccountId } })) ??
            undefined
        );
    }

    async deleteByUserId(userId: string): Promise<boolean> {
        const result = await this.repository.delete({ userId });
        return (result.affected ?? 0) > 0;
    }
}
