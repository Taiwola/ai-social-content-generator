import { Module } from '@nestjs/common';
import { GoogleAuthService } from './google-auth.service';
import { GoogleAuthController } from './google-auth.controller';
import { GoogleAccountStorage } from './google-account.storage';

@Module({
  providers: [GoogleAuthService, GoogleAccountStorage],
  controllers: [GoogleAuthController]
})
export class GoogleAuthModule {}
