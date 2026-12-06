import { Injectable } from '@nestjs/common';
import { OAuthClient } from './entities/oauth-client.entity';
import { OAuthClientQueryFilter } from './interface/query-filter';

@Injectable()
export class OauthClientService implements IService<OAuthClient, OAuthClientQueryFilter> {
    create(data: unknown): Promise<OAuthClient> {
        throw new Error('Method not implemented.');
    }

    find(filter: OAuthClientQueryFilter): Promise<[OAuthClient[], number]> {
        throw new Error('Method not implemented.');
    }

    findById(id: string): Promise<OAuthClient | null> {
        throw new Error('Method not implemented.');
    }

    findOne(filter: OAuthClientQueryFilter): Promise<OAuthClient | null> {
        throw new Error('Method not implemented.');
    }

    exists(filter: OAuthClientQueryFilter): Promise<boolean> {
        throw new Error('Method not implemented.');
    }

    update(id: string, data: unknown): Promise<OAuthClient | null> {
        throw new Error('Method not implemented.');
    }

    remove(filter: OAuthClientQueryFilter): Promise<number> {
        throw new Error('Method not implemented.');
    }

    validateRedirectUri(url: string): Promise<boolean> {
        throw new Error('Method not implemented.');
    }

    validateScopes(scopes: string): Promise<boolean> {
        throw new Error('Method not implemented.');
    }
}
