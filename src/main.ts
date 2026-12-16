import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import { toNodeHandler } from '@modelcontextprotocol/node';
import { mcpHandler } from './modules/mcp/mcp.handler';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.use('/mcp', toNodeHandler(mcpHandler));

  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
