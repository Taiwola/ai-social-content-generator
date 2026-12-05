import { Controller, Get, Post, Body, Patch, Param, Delete, BadRequestException, ParseUUIDPipe } from '@nestjs/common';
import { AuthService } from './auth.service';
import { CodeChallengeDto, CreateAuthDto } from './dto/create-auth.dto';
import { UpdateAuthDto } from './dto/update-auth.dto';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post()
  create(@Body() createAuthDto: CreateAuthDto) {
    return this.authService.create(createAuthDto);
  }

  @Post('challenge')
  async generateCodeChallenge(@Body() createCodeChallengeDto: CodeChallengeDto) {
    const challenge = await this.authService.generateCodeChallenge(createCodeChallengeDto.verifier)
    await this.authService.storeChallenge(challenge);

    return challenge
  }

  @Post('verify-challenge')
  async verifyChallenge(@Body() verifycodeChallengeDto: CodeChallengeDto) {
    const storedChallenge = await this.authService.getStoredChallenge().catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') {
        throw new BadRequestException("No code challenge found")
      }
      throw error
    })
    const verify = await this.authService.verifyChallenge(verifycodeChallengeDto.verifier, storedChallenge)

    if (!verify) {
      throw new BadRequestException("Invalid code verifier")
    }

    await this.authService.clearChallenge();
    return { verified: true }
  }

  @Get()
  findAll() {
    return this.authService.findAll();
  }

  @Get('verifier')
  async generateCodeVerifier() {
    return this.authService.generateCodeVerifier()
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
