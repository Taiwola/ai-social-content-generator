
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { GoogleAccount, GoogleAccountEntity } from './entities/google.entity';

@Injectable()
export class GoogleAccountStorage {
  constructor(
    @InjectRepository(GoogleAccountEntity)
    private readonly repository: Repository<GoogleAccountEntity>,
  ) {}

  async save(account: GoogleAccount): Promise<GoogleAccount> {
    const existingAccount = await this.findByGoogleAccountId(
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

    const userAccount = await this.findByUserId(account.userId);

    if (
      userAccount &&
      userAccount.googleAccountId !== account.googleAccountId
    ) {
      throw new Error(
        'This user already has a linked Google account',
      );
    }

    return this.repository.save(account);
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
