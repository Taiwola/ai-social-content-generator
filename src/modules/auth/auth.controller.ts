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
  HttpException,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import {
  AuthorizationRequestDto,
  ConsentDecisionDto,
  CreateAuthDto,
  LoginDto,
  RevokeRefreshTokenDto,
  RevokeTokenDto,
  TokenRequestDto,
} from './dto/create-auth.dto';
import type { UpdateAuthDto } from './dto/update-auth.dto';
import type { Response, Request } from 'express';
import { AccessTokenGuard, type AuthenticatedRequest } from './guard/access-token.guard';
import { RequireScopes } from './decorator/require-scope.decorator';
import { ScopesGuard } from './guard/scopes.guard';
import { CreateUserDto } from '../users/dto/create-user.dto';
import { JwtAuthGuard } from './guard/jwt.guard';
import { type AuthenticatedUser, CurrentUser } from './decorator/current-user.decorator';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) { }

  @Post()
  create(@Body() createAuthDto: CreateAuthDto) {
    return this.authService.create(createAuthDto);
  }


  @Post('register')
  register(@Body() data: CreateUserDto) {
    return this.authService.register(data);
  }


  @Post('login')
  login(@Body() data: LoginDto) {
    return this.authService.login(data);
  }

  @Post('challenge')
  generateCodeChallenge(@Body() body: {
    verifier: string;
  }) {
    return this.authService.generateCodeChallenge(body.verifier);
  }

  @Post('oauth/token')
  async tokenExchange(@Body() tokenDto: TokenRequestDto) {
    if (tokenDto.grant_type === 'authorization_code') {
      if (!tokenDto.code || !tokenDto.code_verifier || !tokenDto.redirect_uri) {
        throw new HttpException('Missing required parameters for authorization_code grant type', HttpStatus.BAD_REQUEST);
      }

      const authorizationCode = await this.authService.redeemAuthorizationCode(
        tokenDto.code!,
        tokenDto.code_verifier!,
        tokenDto.client_id,
        tokenDto.redirect_uri!,
      );


      const refreshToken = await this.authService.refreshToken(
        authorizationCode.client_id,
        authorizationCode.user_id,
        authorizationCode.scope,
      )

      const accessToken = await this.authService.createAccessToken(
        {
          ...authorizationCode,
          family_id: refreshToken.family_id
        }
      );


      return {
        access_token: accessToken.access_token,
        token_type: 'Bearer',
        expires_in: 25200,
        refresh_token: refreshToken.refresh_token,
      };
    }

    if (tokenDto.grant_type === 'refresh_token') {
      if (!tokenDto.refresh_token) {
        throw new HttpException('Missing required parameter refresh_token for refresh_token grant type', HttpStatus.BAD_REQUEST);
      }

      const tokens = await this.authService.rotateRefreshToken(
        tokenDto.client_id,
        tokenDto.refresh_token,
      );
      return {
        access_token: tokens.access_token,
        token_type: 'Bearer',
        expires_in: 25200,
        refresh_token: tokens.refresh_token,
      };
    }

    throw new HttpException('Invalid grant_type', HttpStatus.BAD_REQUEST);
  }


  @HttpCode(HttpStatus.OK)
  @Post('oauth/revoke')
  async revokeAccessToken(@Body() revokeDto: RevokeTokenDto) {
    await this.authService.revokeToken(
      revokeDto.token,
      revokeDto.client_id,
      revokeDto.token_type_hint,
    );

    return;
  }

  @HttpCode(HttpStatus.OK)
  @Post('oauth/revoke-refresh')
  async revokeRefreshToken(@Body() revokeDto: RevokeRefreshTokenDto) {
    await this.authService.revokeRefreshToken(revokeDto.refresh_token, revokeDto.client_id);
    return
  }



  @UseGuards(JwtAuthGuard)
  @Post('oauth/authorize/:id/consent')
  async decideConsent(
    @Param('id', ParseUUIDPipe) pendingAuthorizationId: string,
    @Body() body: ConsentDecisionDto,
    @Req() req: Request & { user: AuthenticatedUser },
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

  @UseGuards(JwtAuthGuard)
  @Get('profile')
  getProfile(@CurrentUser() user: AuthenticatedUser) {
    return user;
  }

  @UseGuards(JwtAuthGuard)
  @Get('oauth/authorize')
  async authorize(
    @Query() input: AuthorizationRequestDto,
    @Req() req: Request & { user: AuthenticatedUser },
  ) {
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



  // @Get(':id')
  // findOne(@Param('id', ParseUUIDPipe) id: string) {
  //   return this.authService.findOne(+id);
  // }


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
