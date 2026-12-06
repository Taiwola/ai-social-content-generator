import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { ServicesModule } from './services/services.module';
import { OauthClientModule } from './modules/oauth-client/oauth-client.module';

@Module({
  imports: [ServicesModule, AuthModule, UsersModule, OauthClientModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
