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
} from '@nestjs/common';
import { AuthService } from './auth.service';
import {
  AuthorizationRequestDto,
  CreateAuthDto,
  RedeemAuthorizationCodeDto,
} from './dto/create-auth.dto';
import { UpdateAuthDto } from './dto/update-auth.dto';
import { AuthGuard } from './guard/auth.guard';
import { type RequestWithMockUser } from './middleware/mock-auth.middleware';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) { }

  @Post()
  create(@Body() createAuthDto: CreateAuthDto) {
    return this.authService.create(createAuthDto);
  }

  @Post('challenge')
  createAuthorizationCode(@Body() createDto: AuthorizationRequestDto, @Req() req: RequestWithMockUser) {
    return this.authService.createAuthorizationCode(createDto, req.user!.id);
  }

  @Post('verify-challenge')
  async verifyChallenge(@Body() redeemDto: RedeemAuthorizationCodeDto) {
    await this.authService.redeemAuthorizationCode(
      redeemDto.code,
      redeemDto.code_verifier,
    );
    return { verified: true };
  }

  @Get()
  findAll() {
    return this.authService.findAll();
  }

  @UseGuards(AuthGuard)
  @Get('oauth/authorize')
  async authorize(@Query() input: AuthorizationRequestDto, @Req() req: RequestWithMockUser) {
    await this.authService.createAuthorizationCode(input, req.user!.id);

     return { message: 'Authorization request is valid', userId: req.user!.id };
  }

  @Get('verifier')
  generateCodeVerifier() {
    return this.authService.generateCodeVerifier();
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.authService.findOne(+id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() updateAuthDto: UpdateAuthDto) {
    return this.authService.update(+id, updateAuthDto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.authService.remove(+id);
  }
}
