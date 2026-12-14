import { Injectable } from '@nestjs/common';
import { GoogleAccount } from './entities/google.entity';

@Injectable()
export class GoogleAccountStorage {
    private readonly accounts = new Map<string, GoogleAccount>();

    save(account: GoogleAccount): GoogleAccount {
        const existingAccount = this.findByGoogleAccountId(
            account.googleAccountId,
        );
        if (
            existingAccount &&
            existingAccount.userId !== account.userId
        ) {
            throw new Error(
                'This Google account is already linked to another user',
            );
        }

        const userAccount = this.findByUserId(account.userId);

        if (
            userAccount &&
            userAccount.googleAccountId !== account.googleAccountId
        ) {
            throw new Error(
                'This user already has a linked Google account',
            );
        }


        this.accounts.set(account.userId, account);
        return account;
    }

    findByUserId(userId: string): GoogleAccount | undefined {
        return this.accounts.get(userId);
    }

    findByGoogleAccountId(
        googleAccountId: string,
    ): GoogleAccount | undefined {
        return [...this.accounts.values()].find(
            (account) => account.googleAccountId === googleAccountId,
        );
    }


    deleteByUserId(userId: string) {
        return this.accounts.delete(userId);
    }
}