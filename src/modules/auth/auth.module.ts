import { Module } from '@nestjs/common';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { OAuthClientModule } from '../oauth-client/oauth-client.module';

@Module({
  imports: [OAuthClientModule],
  controllers: [AuthController],
  providers: [AuthService],
})
export class AuthModule {}
