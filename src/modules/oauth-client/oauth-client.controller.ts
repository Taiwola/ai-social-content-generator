import { Controller } from '@nestjs/common';
import { OAuthClientService } from './oauth-client.service';

@Controller('oauth-client')
export class OAuthClientController {
  constructor(private readonly oauthClientService: OAuthClientService) {}
}
