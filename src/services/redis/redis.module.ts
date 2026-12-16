import { Inject, Module, OnApplicationShutdown } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { RedisService } from './redis.service';
import { REDIS_CLIENT } from './redis.constants';


@Module({
    imports: [ConfigModule],
    providers: [
        {
            provide: REDIS_CLIENT,
            inject: [ConfigService],
            useFactory: (configService: ConfigService) => {
                return new Redis({
                    host: configService.getOrThrow<string>('redis.host'),
                    port: configService.getOrThrow<number>('redis.port'),
                    password: configService.get<string>('redis.password'),
                    db: configService.getOrThrow<number>('redis.db'),
                });
            },
        },
        RedisService,
    ],
    exports: [RedisService],
})
export class RedisModule implements OnApplicationShutdown {
    constructor(
        @Inject(REDIS_CLIENT)
        private readonly redis: Redis,
    ) { }

    async onApplicationShutdown(): Promise<void> {
        await this.redis.quit();
    }
}