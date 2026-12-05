import { Module } from '@nestjs/common';
import { join } from 'node:path';
import { JsonStorageService } from './jsonStorage.service';

export const AUTH_STORAGE_PATH = 'AUTH_STORAGE_PATH';

@Module({
  providers: [
    {
      provide: AUTH_STORAGE_PATH,
      useValue: join(process.cwd(), '.temp', 'authorization-codes.json'),
    },
    {
      provide: JsonStorageService,
      useFactory: (storagePath: string) => new JsonStorageService(storagePath),
      inject: [AUTH_STORAGE_PATH],
    },
  ],
  exports: [JsonStorageService],
})
export class JsonStorageModule {}
