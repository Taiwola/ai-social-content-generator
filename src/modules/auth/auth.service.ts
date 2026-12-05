import { Injectable } from '@nestjs/common';
import { CreateAuthDto } from './dto/create-auth.dto';
import { UpdateAuthDto } from './dto/update-auth.dto';
import { randomBytes, createHash } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

@Injectable()
export class AuthService {
  private readonly challengeFilePath = join(process.cwd(), '.temp', 'challenge.txt');

  create(createAuthDto: CreateAuthDto) {
    return 'This action adds a new auth';
  }

  findAll() {
    return `This action returns all auth`;
  }

  findOne(id: number) {
    return `This action returns a #${id} auth`;
  }

  update(id: number, updateAuthDto: UpdateAuthDto) {
    return `This action updates a #${id} auth`;
  }

  remove(id: number) {
    return `This action removes a #${id} auth`;
  }


  async generateCodeVerifier(): Promise<string> {
    /**
     * Why 32 bytes?
  - 32 bytes provide 256 bits of randomness.
  - Base64URL encoding produces a 43-character verifier.
  - This satisfies the PKCE verifier length requirement of 43–128 characters.
     */
    return randomBytes(32).toString('base64url')
  }

  async generateCodeChallenge(verifier: string): Promise<string> {
    /**
     * Notice that we hash the original verifier, not the encoded representation of some other value.
      The result is a Base64URL-encoded SHA-256 digest.
     */
    return createHash('sha256').update(verifier).digest("base64url")
  }

  async storeChallenge(challenge: string): Promise<void> {
    await mkdir(join(process.cwd(), '.temp'), { recursive: true });
    await writeFile(this.challengeFilePath, challenge, 'utf8');
  }

  async getStoredChallenge(): Promise<string> {
    return (await readFile(this.challengeFilePath, 'utf8')).trim();
  }

  async clearChallenge(): Promise<void> {
    await unlink(this.challengeFilePath).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'ENOENT') {
        throw error;
      }
    });
  }

  // TO VERIFY THE CHALLENGE, WE NEED TO REGENERATE THE CHALLENGE FROM THE VERIFIER AND COMPARE IT WITH THE STORED CHALLENGE
  async verifyChallenge(verifier: string, challenge: string): Promise<boolean> {
    const calculateChallenge = await this.generateCodeChallenge(verifier)

    if (calculateChallenge !== challenge) {
      return false
    }

    return true
  }
}
