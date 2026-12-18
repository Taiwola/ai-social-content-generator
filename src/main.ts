import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import { toNodeHandler } from '@modelcontextprotocol/node';
import { createMcpHttpHandler } from './modules/mcp/mcp.handler';
import { McpService } from './modules/mcp/mcp.service';
import { JwtAuthMiddleware } from './modules/auth/middleware/jwt-auth.middleware';
import * as express from 'express';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.use(express.urlencoded({ extended: false }));

  const mcpService = app.get(McpService);
  const jwtAuthMiddleware = app.get(JwtAuthMiddleware);

  const mcpHandler = createMcpHttpHandler(mcpService);

  mcpService.setPostsResourceNotifier(() => {
    mcpHandler.notify.resourceUpdated('user://posts');
  });

  app.use(
    '/mcp',
    jwtAuthMiddleware.use.bind(jwtAuthMiddleware),
    toNodeHandler(mcpHandler),
  );

  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
