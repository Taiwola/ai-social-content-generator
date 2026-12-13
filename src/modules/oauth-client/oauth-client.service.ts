import { Injectable } from '@nestjs/common';
import { OAuthClient } from './entities/oauth-client.entity';
import { OAuthClientQueryFilter } from './interface/query-filter';
import { randomBytes } from 'node:crypto';
import { CreateOAuthClientDto } from './dto/create-oauth-client.dto';
import { allowedScopes } from './interface/oauth-client-scope';

@Injectable()
export class OAuthClientService implements IService<OAuthClient, OAuthClientQueryFilter> {
    private readonly oauthClients: OAuthClient[] = [];

    async create(data: CreateOAuthClientDto): Promise<OAuthClient> {

        if (allowedScopes.some((scope) => !data.allowed_scopes.includes(scope))) {
            throw new Error(`Invalid scope(s)(
                ${data.allowed_scopes.filter((scope) => !allowedScopes.includes(scope)).join(', ')}
                ) provided`);
        }

        const client: OAuthClient = {
            client_id: randomBytes(16).toString('hex'),
            client_name: data.client_name.trim(),
            client_type: data.client_type,
            redirect_uris: data.redirect_uris.map((uri) => uri.trim()),
            allowed_scopes: data.allowed_scopes.map((scope) => scope.trim()),
            is_active: true,
        };

        this.oauthClients.push(client);
        return client;
    }

    find(filter: OAuthClientQueryFilter): Promise<[OAuthClient[], number]> {
        throw new Error('Method not implemented.');
    }

    findById(id: string): Promise<OAuthClient | null> {
        throw new Error('Method not implemented.');
    }

    async findOne(filter: OAuthClientQueryFilter): Promise<OAuthClient | null> {
        return this.oauthClients.find((client) => this.matchesFilter(client, filter)) ?? null;
    }

    async exists(filter: OAuthClientQueryFilter): Promise<boolean> {
        return this.oauthClients.some((client) => this.matchesFilter(client, filter));
    }

    update(id: string, data: unknown): Promise<OAuthClient | null> {
        throw new Error('Method not implemented.');
    }

    remove(filter: OAuthClientQueryFilter): Promise<number> {
        throw new Error('Method not implemented.');
    }

    async validateRedirectUri(clientId: string, redirectUri: string): Promise<boolean> {
        const client = await this.findOne({ client_id: clientId });
        if (!client || !client.is_active) {
            return false;
        }
        return client.redirect_uris.includes(redirectUri);
    }

    async validateScopes(clientId: string, scopes: string[]): Promise<boolean> {
        const client = await this.findOne({ client_id: clientId })
        if (!client || !client.is_active) {
            return false;
        }
        return scopes.every((scope) => client.allowed_scopes.includes(scope));
    }

    private matchesFilter(
        client: OAuthClient,
        filter: OAuthClientQueryFilter,
    ): boolean {
        return (
            (filter.client_id === undefined || client.client_id === filter.client_id) &&
            (filter.client_name === undefined || client.client_name === filter.client_name) &&
            (filter.client_type === undefined || client.client_type === filter.client_type) &&
            (filter.is_active === undefined || client.is_active === filter.is_active)
        );
    }

}
