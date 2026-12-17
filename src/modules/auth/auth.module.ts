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

@Module({
  imports: [
    OAuthClientModule,
    TypeOrmModule.forFeature([AccessToken]),
    UsersModule, JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret: configService.getOrThrow<string>('JWT_SECRET'),
        signOptions: {
          expiresIn: '15m',
        },
      }),
    }),],
  controllers: [AuthController],
  providers: [
    AuthService,
    AccessTokenGuard,
    ScopesGuard,
    JwtStrategy,
    JwtAuthMiddleware,
    TypeOrmAccessTokenStorageService,
    UsersModule,
    {
      provide: ACCESS_TOKEN_STORAGE,
      useExisting: TypeOrmAccessTokenStorageService,
    },
  ],
  exports: [JwtAuthMiddleware]
})
export class AuthModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(MockAuthMiddleware)
      .forRoutes({ path: 'auth/oauth/authorize', method: RequestMethod.GET }, {
        path: 'auth/oauth/authorize/:id/consent',
        method: RequestMethod.POST,
      },
        {
          path: 'auth/google',
          method: RequestMethod.GET,
        },
        { path: 'auth/google/refresh', method: RequestMethod.GET },
        { path: 'auth/google/disconnect', method: RequestMethod.DELETE },
      );
  }
}
