import { Module } from '@nestjs/common';
import { OAuthClientService } from './oauth-client.service';
import { OAuthClientController } from './oauth-client.controller';

@Module({
  controllers: [OAuthClientController],
  providers: [OAuthClientService],
  exports: [OAuthClientService],
})
export class OAuthClientModule {}
