import {
  MiddlewareConsumer,
  Module,
  NestModule,
  RequestMethod,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { OAuthClientModule } from '../oauth-client/oauth-client.module';
import { MockAuthMiddleware } from './middleware/mock-auth.middleware';
import { AccessTokenGuard } from './guard/access-token.guard';
import { ScopesGuard } from './guard/scopes.guard';
import { UsersModule } from '../users/users.module';
import { JwtModule } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { JwtStrategy } from './strategies/jwt.strategy';
import { JwtAuthMiddleware } from './middleware/jwt-auth.middleware';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccessToken } from './entities/token.entity';
import { ACCESS_TOKEN_STORAGE } from '@/services/jsonStorageService/access-token-storage.interface';
import { TypeOrmAccessTokenStorageService } from './services/typeorm-access-token-storage.service';
import { OAuthAuthorizationCode } from './entities/oauth-authorization-code.entity';
import { OAuthPendingAuthorization } from './entities/oauth-pending-authorization.entity';
import { OAuthRefreshToken } from './entities/oauth-refresh-token.entity';
import {
  TypeOrmAuthorizationCodeStorageService,
  TypeOrmPendingAuthorizationStorageService,
  TypeOrmRefreshTokenStorageService,
} from './services/typeorm-oauth-storage.service';
import { AUTHORIZATION_CODE_STORAGE } from '@/services/jsonStorageService/authorization-code-storage.interface';
import { PENDING_AUTHORIZATION_STORAGE } from '@/services/jsonStorageService/pending-authorization-storage.interface';
import { REFRESH_TOKEN_STORAGE } from '@/services/jsonStorageService/refresh-token-storage.interface';
import { AuthMetadataController } from './auth-metadata.controller';

@Module({
  imports: [
    OAuthClientModule,
    TypeOrmModule.forFeature([
      AccessToken,
      OAuthAuthorizationCode,
      OAuthPendingAuthorization,
      OAuthRefreshToken,
    ]),
    UsersModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret: configService.getOrThrow<string>('JWT_SECRET'),
        signOptions: {
          expiresIn: '7h',
        },
      }),
    }),
  ],
  controllers: [AuthController, AuthMetadataController],
  providers: [
    AuthService,
    AccessTokenGuard,
    ScopesGuard,
    JwtStrategy,
    JwtAuthMiddleware,
    TypeOrmAccessTokenStorageService,
    TypeOrmAuthorizationCodeStorageService,
    TypeOrmPendingAuthorizationStorageService,
    TypeOrmRefreshTokenStorageService,
    {
      provide: ACCESS_TOKEN_STORAGE,
      useExisting: TypeOrmAccessTokenStorageService,
    },
    {
      provide: AUTHORIZATION_CODE_STORAGE,
      useExisting: TypeOrmAuthorizationCodeStorageService,
    },
    {
      provide: PENDING_AUTHORIZATION_STORAGE,
      useExisting: TypeOrmPendingAuthorizationStorageService,
    },
    {
      provide: REFRESH_TOKEN_STORAGE,
      useExisting: TypeOrmRefreshTokenStorageService,
    },
  ],
  exports: [JwtAuthMiddleware]
})
export class AuthModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(MockAuthMiddleware)
      .forRoutes({
        path: 'auth/google',
        method: RequestMethod.GET,
      }, {
        path: 'auth/google/refresh',
        method: RequestMethod.GET,
      }, {
        path: 'auth/google/disconnect',
        method: RequestMethod.DELETE,
      });
  }
}
