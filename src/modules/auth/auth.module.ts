import { Module } from '@nestjs/common';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { join } from 'node:path';


export const AUTH_STORAGE_PATH = 'authorization-codes.json';

@Module({
  controllers: [AuthController],
  providers: [
    {
      provide: AUTH_STORAGE_PATH,
      useValue: join(process.cwd(), '.temp', 'authorization-codes.json'),
    },
    {
      provide: AuthService,
      useFactory: (storagePath: string) => new AuthService(storagePath),
      inject: [AUTH_STORAGE_PATH],
    },
  ],
})
export class AuthModule { }
