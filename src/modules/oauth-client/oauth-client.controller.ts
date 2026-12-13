import {
  BadRequestException,
  Body,
  Controller,
  Post,
  UsePipes,
} from '@nestjs/common';
import { CreateOAuthClientDto } from './dto/create-oauth-client.dto';
import { OAuthClientService } from './oauth-client.service';
import { CreateOAuthClientValidationPipe } from './pipes/create-oauth-client-validation.pipe';
import { allowedScopes } from './interface/oauth-client-scope';

@Controller('oauth-client')
export class OAuthClientController {
  constructor(private readonly oauthClientService: OAuthClientService) { }

  @Post()
  @UsePipes(new CreateOAuthClientValidationPipe())
  async create(@Body() createOAuthClientDto: CreateOAuthClientDto) {
    const clientName = createOAuthClientDto.client_name.trim();
    const scopes = createOAuthClientDto.allowed_scopes.map(
      (scope) => scope.trim(),
    );
    const clientExist = await this.oauthClientService.exists({ client_name: clientName });
    if (clientExist) {
      throw new BadRequestException('Client with the same name already exists');
    }

    if (scopes.some((scope) => !allowedScopes.includes(scope))) {
      throw new BadRequestException(`Invalid scope(s)(
                    ${scopes.filter((scope) => !allowedScopes.includes(scope)).join(', ')}
                    ) provided`);
    }
    return await this.oauthClientService.create({
      ...createOAuthClientDto,
      client_name: clientName,
      allowed_scopes: scopes,
    });
  }
}
