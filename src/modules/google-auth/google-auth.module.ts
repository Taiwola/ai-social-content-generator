import { Module } from '@nestjs/common';
import { GoogleAuthService } from './google-auth.service';
import { GoogleAuthController } from './google-auth.controller';
import { GoogleAccountStorage } from './google-account.storage';
import { GoogleTokenEncryptionService } from './google-token-encryption.service';
import { GoogleAccountEntity } from './entities/google.entity';
import { TypeOrmModule } from '@nestjs/typeorm';

@Module({
    imports: [TypeOrmModule.forFeature([GoogleAccountEntity]),],
    providers: [GoogleAuthService, GoogleAccountStorage, GoogleTokenEncryptionService],
    controllers: [GoogleAuthController]
})
export class GoogleAuthModule { }
