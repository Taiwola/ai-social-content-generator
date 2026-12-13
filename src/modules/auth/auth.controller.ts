import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  ParseUUIDPipe,
  Query,
  UseGuards,
  Req,
  Res,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import {
  AuthorizationRequestDto,
  ConsentDecisionDto,
  CreateAuthDto,
  RevokeAccessTokenDto,
  TokenRequestDto,
} from './dto/create-auth.dto';
import { UpdateAuthDto } from './dto/update-auth.dto';
import { AuthGuard } from './guard/auth.guard';
import { type RequestWithMockUser } from './middleware/mock-auth.middleware';
import type { Response } from 'express';
import { AccessTokenGuard, type AuthenticatedRequest } from './guard/access-token.guard';
import { RequireScopes } from './decorator/require-scope.decorator';
import { ScopesGuard } from './guard/scopes.guard';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) { }

  @Post()
  create(@Body() createAuthDto: CreateAuthDto) {
    return this.authService.create(createAuthDto);
  }

  @Post('challenge')
  generateCodeChallenge(@Body() body: {
    verifier: string;
  }) {
    return this.authService.generateCodeChallenge(body.verifier);
  }

  @Post('oauth/token')
  async tokenExchange(@Body() tokenDto: TokenRequestDto) {
    const authorizationCode = await this.authService.redeemAuthorizationCode(
      tokenDto.code,
      tokenDto.code_verifier,
      tokenDto.client_id,
      tokenDto.redirect_uri,
      tokenDto.grant_type,
    );

    const accessToken = await this.authService.createAccessToken(
      authorizationCode,
    );

    return {
      access_token: accessToken.access_token,
      token_type: 'Bearer',
      expires_in: 3600,
    };
  }


  @HttpCode(HttpStatus.OK)
  @Post('oauth/revoke') 
  async revokeAccessToken(@Body() revokeDto: RevokeAccessTokenDto) {
    await this.authService.revokeAccessToken(revokeDto.access_token, revokeDto.client_id);
    return { message: 'Access token revoked successfully' };
  }



  @UseGuards(AuthGuard)
  @Post('oauth/authorize/:id/consent')
  async decideConsent(
    @Param('id', ParseUUIDPipe) pendingAuthorizationId: string,
    @Body() body: ConsentDecisionDto,
    @Req() req: RequestWithMockUser,
    @Res() res: Response,
  ) {
    const userId = req.user!.id;

    const result = await this.authService.decideConsent(
      pendingAuthorizationId,
      userId,
      body.decision,
    );

    const redirectUrl = new URL(result.redirect_uri);

    if (result.decision === 'approved') {
      redirectUrl.searchParams.set('code', result.code!);
    } else {
      redirectUrl.searchParams.set('error', 'access_denied');
    }

    if (result.state) {
      redirectUrl.searchParams.set('state', result.state);
    }

    return res.redirect(302, redirectUrl.toString());
  }


  @Get()
  findAll() {
    return this.authService.findAll();
  }

  @UseGuards(AuthGuard)
  @Get('oauth/authorize')
  async authorize(@Query() input: AuthorizationRequestDto, @Req() req: RequestWithMockUser) {
    const userId = req.user!.id;
    const pendingAuthorizationId =
      await this.authService.createPendingAuthorization(input, userId);
    const consentData = await this.authService.getPendingAuthorizationForConsent(
      pendingAuthorizationId,
      userId,
    );

    return consentData
  }

  @RequireScopes('profile:read')
  @UseGuards(AccessTokenGuard, ScopesGuard)
  @Get('oauth/me')
  getAuthenticatedUser(@Req() req: AuthenticatedRequest) {
    return req.auth;
  }

  @Get('verifier')
  generateCodeVerifier() {
    return this.authService.generateCodeVerifier();
  }



  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.authService.findOne(+id);
  }


  @UseGuards(AccessTokenGuard, ScopesGuard)
  @RequireScopes('profile:write')
  @Patch('oauth/me')
  updateAuthenticatedUser(@Req() req: AuthenticatedRequest) {
    return {
      message: 'Profile update permission granted',
      userId: req.auth?.userId,
    };
  }

  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() updateAuthDto: UpdateAuthDto) {
    return this.authService.update(+id, updateAuthDto);
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.authService.remove(+id);
  }
}
