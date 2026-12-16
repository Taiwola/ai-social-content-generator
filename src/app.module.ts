import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { ServicesModule } from './services/services.module';
import { OAuthClientModule } from './modules/oauth-client/oauth-client.module';
import { GoogleAuthModule } from './modules/google-auth/google-auth.module';
import databaseConfig from './config/database.config';
import { TypeOrmModule } from '@nestjs/typeorm';
import redisConfig from './config/redis.config';
import { McpModule } from './modules/mcp/mcp.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
      load: [databaseConfig, redisConfig]
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) =>
        configService.getOrThrow('database'),
    }),
    ServicesModule,
    AuthModule,
    UsersModule,
    OAuthClientModule,
    GoogleAuthModule,
    McpModule
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule { }
