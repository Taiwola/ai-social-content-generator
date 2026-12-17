import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { OAuthClient } from './entities/oauth-client.entity';
import { OAuthClientQueryFilter } from './interface/query-filter';
import { randomBytes } from 'node:crypto';
import { CreateOAuthClientDto } from './dto/create-oauth-client.dto';

@Injectable()
export class OAuthClientService implements IService<OAuthClient, OAuthClientQueryFilter> {
    constructor(
        @InjectRepository(OAuthClient)
        private readonly oauthClientRepository: Repository<OAuthClient>,
    ) { }

    async create(data: CreateOAuthClientDto): Promise<OAuthClient> {
        const client = this.oauthClientRepository.create({
            client_id: randomBytes(16).toString('hex'),
            client_name: data.client_name.trim(),
            client_type: data.client_type,
            redirect_uris: data.redirect_uris.map((uri) => uri.trim()),
            allowed_scopes: data.allowed_scopes.map((scope) => scope.trim()),
            is_active: true,
        });

        return this.oauthClientRepository.save(client);
    }

    find(filter: OAuthClientQueryFilter): Promise<[OAuthClient[], number]> {
        return this.oauthClientRepository.findAndCount({ where: filter });
    }

    findById(id: string): Promise<OAuthClient | null> {
        return this.oauthClientRepository.findOneBy({ client_id: id });
    }

    async findOne(filter: OAuthClientQueryFilter): Promise<OAuthClient | null> {
        return this.oauthClientRepository.findOne({ where: filter });
    }

    async exists(filter: OAuthClientQueryFilter): Promise<boolean> {
        return this.oauthClientRepository.exists({ where: filter });
    }

    async update(entity: OAuthClient, data: unknown): Promise<OAuthClient | null> {
        const updatedClient = this.oauthClientRepository.merge(
            entity,
            data as Partial<OAuthClient>,
        );
        return this.oauthClientRepository.save(updatedClient);
    }

    async remove(filter: OAuthClientQueryFilter): Promise<number> {
        const result = await this.oauthClientRepository.delete(filter);
        return result.affected ?? 0;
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
}
