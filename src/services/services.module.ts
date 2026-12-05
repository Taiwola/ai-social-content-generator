import { Global, Module } from '@nestjs/common';
import { JsonStorageModule } from './jsonStorageService/jsonStorage.module';

@Global()
@Module({
  imports: [JsonStorageModule],
  exports: [JsonStorageModule],
})
export class ServicesModule {}
