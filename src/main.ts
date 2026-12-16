import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import { toNodeHandler } from '@modelcontextprotocol/node';
import { createMcpHttpHandler } from './modules/mcp/mcp.handler';
import { McpService } from './modules/mcp/mcp.service';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const mcpService = app.get(McpService);

  app.use('/mcp', toNodeHandler(createMcpHttpHandler(mcpService)));

  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
