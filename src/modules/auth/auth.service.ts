import { BadRequestException, ConflictException, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { randomBytes, randomUUID, createHash } from 'node:crypto';
import {
  AuthorizationRequestDto,
  CreateAuthDto,
  LoginDto,
} from './dto/create-auth.dto';
import { UpdateAuthDto } from './dto/update-auth.dto';
import { AuthorizationCode } from './entities/auth.entity';
import { ACCESS_TOKEN_STORAGE } from '../../services/jsonStorageService/access-token-storage.interface';
import type { AccessTokenStorage } from '../../services/jsonStorageService/access-token-storage.interface';
import { AUTHORIZATION_CODE_STORAGE } from '../../services/jsonStorageService/authorization-code-storage.interface';
import type { AuthorizationCodeStorage } from '../../services/jsonStorageService/authorization-code-storage.interface';
import { OAuthClientService } from '../oauth-client/oauth-client.service';
import type { PendingAuthorizationStorage } from '../../services/jsonStorageService/pending-authorization-storage.interface';
import { PENDING_AUTHORIZATION_STORAGE } from '../../services/jsonStorageService/pending-authorization-storage.interface';
import type { PendingAuthorization } from './entities/pending-authorization.entity';
import {
  REFRESH_TOKEN_STORAGE,
} from '../../services/jsonStorageService/refresh-token-storage.interface';
import type { RefreshTokenStorage } from '../../services/jsonStorageService/refresh-token-storage.interface';
import { RefreshToken } from './entities/refresh-token.entity';
import { UsersService } from '../users/users.service';
import { CreateUserDto } from '../users/dto/create-user.dto';
import { User } from '../users/entities/user.entity';
import { JwtService } from '@nestjs/jwt';

const AUTHORIZATION_CODE_TTL_MS = 10 * 60 * 1000;
const PENDING_AUTHORIZATION_TTL_MS = 10 * 60 * 1000;

@Injectable()
export class AuthService {
  constructor(
    @Inject(AUTHORIZATION_CODE_STORAGE)
    private readonly authorizationCodeStorage: AuthorizationCodeStorage,
    @Inject(ACCESS_TOKEN_STORAGE)
    private readonly accessTokenStorage: AccessTokenStorage,
    private readonly oauthClientService: OAuthClientService,
    @Inject(PENDING_AUTHORIZATION_STORAGE)
    private readonly pendingAuthorizationStorage: PendingAuthorizationStorage,
    @Inject(REFRESH_TOKEN_STORAGE)
    private readonly refreshTokenStorage: RefreshTokenStorage,
    private usersService: UsersService,
    private readonly jwtService: JwtService,
  ) { }

  create(createAuthDto: CreateAuthDto) {
    return 'This action adds a new auth';
  }

  async register(data: CreateUserDto): Promise<User> {
    const existingUser = await this.usersService.exists({
      email: data.email,
    });

    if (existingUser) {
      throw new ConflictException('Email is already registered');
    }

    return this.usersService.create({
      email: data.email,
      firstName: data.firstName,
      lastName: data.lastName,
      password: data.password,
    });
  }

  async login(data: LoginDto) {
    const user = await this.usersService.findByEmailWithPassword(
      data.email,
    );

    if (!user || !(await user.comparePassword(data.password))) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const payload = {
      sub: user.id,
      email: user.email,
    };

    const accessToken = await this.jwtService.signAsync(payload);

    return {
      accessToken,
      tokenType: 'Bearer',
      expiresIn: 25200,
    };
  }

  findAll() {
    return `This action returns all auth`;
  }

  findOne(id: number) {
    return `This action returns a #${id} auth`;
  }

  update(id: number, updateAuthDto: UpdateAuthDto) {
    return `This action updates a #${id} auth`;
  }

  remove(id: number) {
    return `This action removes a #${id} auth`;
  }

  generateCodeVerifier(): string {
    return randomBytes(32).toString('base64url');
  }

  generateCodeChallenge(verifier: string): string {
    return createHash('sha256').update(verifier).digest('base64url');
  }

  async createAuthorizationCode(
    pendingAuthorization: PendingAuthorization,
  ): Promise<{ code: string; expires_at: string }> {


    const code = randomBytes(32).toString('base64url');
    const record: AuthorizationCode = {
      id: randomUUID(),
      code_hash: this.hashValue(code),
      client_id: pendingAuthorization.client_id,
      user_id: pendingAuthorization.user_id,
      code_challenge: pendingAuthorization.code_challenge,
      code_challenge_method: 'S256',
      redirect_uri: pendingAuthorization.redirect_uri,
      resource: pendingAuthorization.resource,
      scope: [...pendingAuthorization.scope],
      expires_at: new Date(
        Date.now() + AUTHORIZATION_CODE_TTL_MS,
      ).toISOString(),
      used_at: null,
    };

    await this.authorizationCodeStorage.updateAuthorizationCodes((records) => {
      records.push(record);
    });

    return { code, expires_at: record.expires_at };
  }

  async redeemAuthorizationCode(
    code: string,
    verifier: string,
    clientId: string,
    redirectUri: string,
  ): Promise<AuthorizationCode> {
    if (typeof code !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(code)) {
      throw new BadRequestException('Invalid authorization code');
    }

    if (
      typeof verifier !== 'string' ||
      verifier.length < 43 ||
      verifier.length > 128 ||
      !/^[A-Za-z0-9._~-]+$/.test(verifier)
    ) {
      throw new BadRequestException('Invalid code verifier');
    }

    await this.validateTokenExchangeClient(clientId);

    return this.authorizationCodeStorage.updateAuthorizationCodes((records) => {
      const codeHash = this.hashValue(code);
      const record = records.find((item) => item.code_hash === codeHash);

      if (
        !record ||
        record.used_at !== null ||
        Date.parse(record.expires_at) <= Date.now()
      ) {
        throw new BadRequestException(
          'Authorization code is invalid, expired, or already used',
        );
      }

      if (record.client_id !== clientId) {
        throw new BadRequestException('Invalid client');
      }

      if (record.redirect_uri !== redirectUri) {
        throw new BadRequestException('Invalid redirect_uri');
      }

      if (this.generateCodeChallenge(verifier) !== record.code_challenge) {
        throw new BadRequestException('Invalid code verifier');
      }

      record.used_at = new Date().toISOString();
      return record;
    });
  }

  async validateAuthorizationRequest(
    input: AuthorizationRequestDto,
  ): Promise<void> {
    const client = await this.oauthClientService.findOne({
      client_id: input.client_id,
    });
    if (!client || !client.is_active) {
      throw new BadRequestException('Invalid client_id');
    }
    if (client.client_type !== 'public') {
      throw new BadRequestException('Only public clients are supported');
    }

    if (input.resource !== process.env.MCP_RESOURCE_URL) {
      throw new BadRequestException('Invalid resource');
    }

    const redirectUriValid = await this.oauthClientService.validateRedirectUri(
      input.client_id,
      input.redirect_uri,
    );
    if (!redirectUriValid) {
      throw new BadRequestException('Invalid redirect_uri');
    }

    if (!input.scope || !input.scope.trim()) {
      throw new BadRequestException('Scope is required');
    }
    const scopes = input.scope.trim().split(/\s+/);
    const scopesValid = await this.oauthClientService.validateScopes(
      input.client_id,
      scopes,
    );
    if (!scopesValid) {
      throw new BadRequestException('Invalid scope');
    }
    if (input.code_challenge_method !== 'S256') {
      throw new BadRequestException('Invalid code challenge method');
    }

    if (
      typeof input.code_challenge !== 'string' ||
      !/^[A-Za-z0-9_-]{43}$/.test(input.code_challenge)
    ) {
      throw new BadRequestException('Invalid code challenge');
    }
  }


  async getPendingAuthorizationForConsent(
    pendingAuthorizationId: string,
    userId: string,
  ): Promise<{
    clientName: string;
    scopes: string[];
    pendingAuthorizationId: string;
  }> {
    const pendingAuthorization =
      await this.pendingAuthorizationStorage.findByIdAndUserId(
        pendingAuthorizationId,
        userId,
      );
    if (!pendingAuthorization) {
      throw new BadRequestException('Pending authorization not found');
    }

    if (pendingAuthorization.status !== 'pending') {
      throw new BadRequestException(
        'Authorization request has already been decided',
      );
    }

    const expiresAt = Date.parse(pendingAuthorization.expires_at);
    if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
      throw new BadRequestException('Pending authorization has expired');
    }

    const client = await this.oauthClientService.findOne({
      client_id: pendingAuthorization.client_id,
    });
    if (!client) {
      throw new BadRequestException('OAuth client no longer exists');
    }

    return {
      clientName: client.client_name,
      scopes: [...pendingAuthorization.scope],
      pendingAuthorizationId: pendingAuthorization.id,
    };
  }

  async createPendingAuthorization(
    input: AuthorizationRequestDto,
    userId: string,
  ): Promise<string> {
    await this.validateAuthorizationRequest(input);
    const pendingRecordId = randomUUID();
    const pendingRecord: PendingAuthorization = {
      client_id: input.client_id,
      user_id: userId,
      redirect_uri: input.redirect_uri,
      scope: input.scope.trim().split(/\s+/),
      state: input.state,
      resource: input.resource,
      code_challenge: input.code_challenge,
      code_challenge_method: 'S256',
      decided_at: null,
      status: 'pending',
      created_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + PENDING_AUTHORIZATION_TTL_MS).toISOString(),
      id: pendingRecordId,
    }

    await this.pendingAuthorizationStorage.create(pendingRecord);

    return pendingRecord.id;
  }

  async decideConsent(pendingAuthorizationId: string, userId: string, decision: 'approve' | 'deny') {
    const updatedRecord =
      await this.pendingAuthorizationStorage.updateByIdAndUserId(
        pendingAuthorizationId,
        userId,
        (record) => {
          if (record.status !== 'pending') {
            throw new BadRequestException(
              'Authorization request has already been decided',
            );
          }

          const expiresAt = Date.parse(record.expires_at);
          if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
            throw new BadRequestException('Pending authorization has expired');
          }

          record.status = decision === 'approve' ? 'approved' : 'denied';
          record.decided_at = new Date().toISOString();
          return record;
        },
      );

    if (!updatedRecord) {
      throw new BadRequestException('Pending authorization not found');
    }

    if (decision === 'deny') {
      return {
        decision: 'denied',
        redirect_uri: updatedRecord.redirect_uri,
        state: updatedRecord.state,
      };
    }

    const { code, expires_at } =
      await this.createAuthorizationCode(updatedRecord);
    return { decision: 'approved', code, expires_at, redirect_uri: updatedRecord.redirect_uri, state: updatedRecord.state };
  }

  async createAccessToken(
    authorizationCode: Pick<
      AuthorizationCode,
      'client_id' | 'user_id' | 'scope'
    > & { family_id: string }
  ): Promise<{ access_token: string; expires_at: string }> {
    const accessToken = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + 7 * 60 * 60 * 1000);

    await this.accessTokenStorage.createAccessToken({
      token_hash: this.hashValue(accessToken),
      client_id: authorizationCode.client_id,
      family_id: authorizationCode.family_id,
      user_id: authorizationCode.user_id,
      scope: [...authorizationCode.scope],
      expires_at: expiresAt,
      revoked_at: null,
    });

    return {
      access_token: accessToken,
      expires_at: expiresAt.toISOString(),
    };
  }

  async revokeAccessToken(accessToken: string, clientId: string): Promise<void> {
    const hashValue = this.hashValue(accessToken);
    await this.accessTokenStorage.revokeAccessToken(hashValue, clientId);
  }

  async refreshToken(
    clientId: string,
    userId: string,
    scopes: string[],
  ) {
    const refreshToken = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(); // 30 days
    const familyId = randomUUID()

    await this.refreshTokenStorage.updateRefreshTokens((records) => {
      records.push({
        id: randomUUID(),
        family_id: familyId,
        token_hash: this.hashValue(refreshToken),
        client_id: clientId,
        user_id: userId,
        scope: [...scopes],
        created_at: new Date().toISOString(),
        expires_at: expiresAt,
      });
    });

    return { refresh_token: refreshToken, expires_at: expiresAt, family_id: familyId };
  }

  async rotateRefreshToken(clientId: string, refreshToken: string) {
    // check if oauth client is still valid
    await this.validateTokenExchangeClient(clientId);
    const hashValue = this.hashValue(refreshToken);
    const existingToken = await this.refreshTokenStorage.findRefreshTokenByHash(hashValue);

    if (
      !existingToken ||
      existingToken.client_id !== clientId ||
      !Number.isFinite(Date.parse(existingToken.expires_at)) ||
      Date.parse(existingToken.expires_at) <= Date.now()
    ) {
      throw new BadRequestException('Invalid or expired refresh token');
    }

    if (existingToken.revoked_at) {
      if (existingToken.replaced_by) {
        await this.refreshTokenStorage.revokeTokenFamily(
          existingToken.family_id,
        );
        await this.accessTokenStorage.revokeTokenFamily(existingToken.family_id);
      }

      throw new BadRequestException('Refresh token has been revoked');
    }

    // we want to revoke the existing token and mark it as replaced by the new token
    const rawToken = randomBytes(32).toString('base64url');
    const newToken: RefreshToken = {
      id: randomUUID(),
      family_id: existingToken.family_id,
      token_hash: this.hashValue(rawToken),
      client_id: clientId,
      user_id: existingToken.user_id,
      scope: [...existingToken.scope],
      created_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(), // 30 days
    };

    const rotated = await this.refreshTokenStorage.rotateRefreshToken(hashValue, clientId, newToken);
    if (!rotated) {
      const currentToken =
        await this.refreshTokenStorage.findRefreshTokenByHash(hashValue);

      if (
        currentToken &&
        currentToken.revoked_at &&
        currentToken.replaced_by
      ) {
        await this.refreshTokenStorage.revokeTokenFamily(
          currentToken.family_id,
        );
        await this.accessTokenStorage.revokeTokenFamily(currentToken.family_id);
        throw new BadRequestException('Refresh token reuse detected');
      }

      throw new BadRequestException('Failed to rotate refresh token');
    }
    const accessToken = await this.createAccessToken(existingToken);
    return {
      access_token: accessToken.access_token,
      expires_at: accessToken.expires_at,
      refresh_token: rawToken,
      refresh_token_expires_at: newToken.expires_at,
    };
  }

  async revokeRefreshToken(
    refreshToken: string,
    clientId: string,
  ): Promise<void> {
    await this.validateTokenExchangeClient(clientId);
    const hashValue = this.hashValue(refreshToken);

    await this.refreshTokenStorage.revokeRefreshToken(hashValue, clientId);
  }

  async revokeToken(
    token: string,
    clientId: string,
    tokenTypeHint?: string,
  ): Promise<void> {
    const tokenHash = this.hashValue(token);

    if (tokenTypeHint === 'access_token') {
      const accessToken =
        await this.accessTokenStorage.findAccessTokenByHash(tokenHash);

      if (accessToken?.client_id === clientId) {
        await this.revokeAccessToken(token, clientId);
        return;
      }
    }

    if (tokenTypeHint === 'refresh_token') {
      const refreshToken =
        await this.refreshTokenStorage.findRefreshTokenByHash(tokenHash);

      if (refreshToken?.client_id === clientId) {
        await this.revokeRefreshToken(token, clientId);
        return;
      }
    }

    const accessToken =
      await this.accessTokenStorage.findAccessTokenByHash(tokenHash);

    if (accessToken?.client_id === clientId) {
      await this.revokeAccessToken(token, clientId);
      return;
    }

    const refreshToken =
      await this.refreshTokenStorage.findRefreshTokenByHash(tokenHash);

    if (refreshToken?.client_id === clientId) {
      await this.revokeRefreshToken(token, clientId);
    }
  }

  private hashValue(code: string): string {
    return createHash('sha256').update(code).digest('hex');
  }

  private async validateTokenExchangeClient(
    clientId: string,
  ): Promise<void> {
    const client = await this.oauthClientService.findOne({
      client_id: clientId,
    });
    if (!client || !client.is_active) {
      throw new BadRequestException('Invalid or inactive client');
    }
    if (client.client_type !== 'public') {
      throw new BadRequestException('Confidential clients are not supported');
    }
  }

  async validateAccessToken(accessToken: string): Promise<{ client_id: string; user_id: string; scope: string[] }> {
    if (typeof accessToken !== 'string' || accessToken.trim().length === 0) {
      throw new BadRequestException(
        'Access token is invalid, expired, or revoked',
      );
    }

    const hashValue = this.hashValue(accessToken);
    const token = await this.accessTokenStorage.findAccessTokenByHash(hashValue);
    if (
      !token ||
      token.revoked_at != null ||
      !Number.isFinite(token.expires_at.getTime()) ||
      token.expires_at.getTime() <= Date.now()
    ) {
      throw new BadRequestException(
        'Access token is invalid, expired, or revoked',
      );
    }

    return {
      client_id: token.client_id,
      user_id: token.user_id,
      scope: [...token.scope],
    };
  }
}
