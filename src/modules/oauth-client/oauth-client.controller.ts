import { Controller } from '@nestjs/common';
import { OauthClientService } from './oauth-client.service';

@Controller('oauth-client')
export class OauthClientController {
  constructor(private readonly oauthClientService: OauthClientService) {}
}
