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

@Module({
  imports: [OAuthClientModule, UsersModule],
  controllers: [AuthController],
  providers: [AuthService, AccessTokenGuard, ScopesGuard],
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
