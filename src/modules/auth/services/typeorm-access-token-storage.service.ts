
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AccessToken } from '../entities/token.entity';
import {
    AccessTokenStorage,
} from '../../../services/jsonStorageService/access-token-storage.interface';

@Injectable()
export class TypeOrmAccessTokenStorageService
    implements AccessTokenStorage {
    constructor(
        @InjectRepository(AccessToken)
        private readonly accessTokenRepository: Repository<AccessToken>,
    ) { }

    async findAccessTokenByHash(
        tokenHash: string,
    ): Promise<AccessToken | null> {
        return this.accessTokenRepository.findOneBy({
            token_hash: tokenHash,
        });
    }

    async createAccessToken(
        accessToken: AccessToken,
    ): Promise<AccessToken> {
        return this.accessTokenRepository.save(accessToken);
    }

    async revokeTokenFamily(familyId: string): Promise<boolean> {
        const result = await this.accessTokenRepository
            .createQueryBuilder()
            .update(AccessToken)
            .set({ revoked_at: new Date() })
            .where('family_id = :familyId', { familyId })
            .andWhere('revoked_at IS NULL')
            .execute();

        return (result.affected ?? 0) > 0;
    }

    async revokeAccessToken(
        tokenHash: string,
        clientId: string,
    ): Promise<boolean> {
        const result = await this.accessTokenRepository
            .createQueryBuilder()
            .update(AccessToken)
            .set({ revoked_at: new Date() })
            .where('token_hash = :tokenHash', { tokenHash })
            .andWhere('client_id = :clientId', { clientId })
            .andWhere('revoked_at IS NULL')
            .execute();

        return (result.affected ?? 0) > 0;
    }
}
