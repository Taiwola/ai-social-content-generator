import {
  Body,
  Controller,
  Post,
  UsePipes,
} from '@nestjs/common';
import { CreateOAuthClientDto } from './dto/create-oauth-client.dto';
import { OAuthClientService } from './oauth-client.service';
import { CreateOAuthClientValidationPipe } from './pipes/create-oauth-client-validation.pipe';

@Controller('oauth-client')
export class OAuthClientController {
  constructor(private readonly oauthClientService: OAuthClientService) {}

  @Post()
  @UsePipes(new CreateOAuthClientValidationPipe())
  create(@Body() createOAuthClientDto: CreateOAuthClientDto) {
    return this.oauthClientService.create(createOAuthClientDto);
  }
}
