import { Global, Module } from '@nestjs/common';
import { JsonStorageModule } from './jsonStorageService/jsonStorage.module';
import { RedisModule } from './redis/redis.module';

@Global()
@Module({
  imports: [JsonStorageModule, RedisModule],
  exports: [JsonStorageModule, RedisModule],
})
export class ServicesModule {}
