import { Module } from '@nestjs/common';
import { OauthClientService } from './oauth-client.service';
import { OauthClientController } from './oauth-client.controller';

@Module({
  controllers: [OauthClientController],
  providers: [OauthClientService],
})
export class OauthClientModule {}
