import { Module } from '@nestjs/common';
import { GoogleAuthService } from './google-auth.service';
import { GoogleAuthController } from './google-auth.controller';
import { GoogleAccountStorage } from './google-account.storage';
import { GoogleTokenEncryptionService } from './google-token-encryption.service';

@Module({
  providers: [GoogleAuthService, GoogleAccountStorage, GoogleTokenEncryptionService],
  controllers: [GoogleAuthController]
})
export class GoogleAuthModule {}
