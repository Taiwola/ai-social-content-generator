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

@Module({
  imports: [OAuthClientModule],
  controllers: [AuthController],
  providers: [AuthService, MockAuthMiddleware],
})
export class AuthModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(MockAuthMiddleware)
      .forRoutes({ path: 'auth/oauth/authorize', method: RequestMethod.GET });
  }
}
