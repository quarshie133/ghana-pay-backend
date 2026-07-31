import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import { WinstonModule } from 'nest-winston';
import cookieParser from 'cookie-parser';
import { WsAdapter } from '@nestjs/platform-ws';
import { structuredWinstonLoggerConfig } from './common/logger/winston-structured.logger';
import { initOpenTelemetry } from './otel/tracing';

async function bootstrap() {
  // Initialize OpenTelemetry Tracing
  initOpenTelemetry();

  const app = await NestFactory.create(AppModule, {
    logger: WinstonModule.createLogger(structuredWinstonLoggerConfig),
  });

  const configService = app.get(ConfigService);
  const port = configService.get<number>('port');
  const frontendUrl = configService.get<string>('frontendUrl');

  app.enableCors({
    origin: [
      frontendUrl,
      'http://localhost:3000',
      'http://127.0.0.1:3000',
    ].filter(Boolean) as string[],
    credentials: true,
  });

  app.use(cookieParser());
  app.useWebSocketAdapter(new WsAdapter(app));

  // Swagger Configuration
  const config = new DocumentBuilder()
    .setTitle('GhanaPay Enterprise API')
    .setDescription('GhanaPay PCI-DSS compliant secure financial API documentation')
    .setVersion('1.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);

  await app.listen(Number(port) || 3001);
  console.log(`GhanaPay API running on: http://localhost:${port}`);
  console.log(`Swagger docs available at: http://localhost:${port}/api/docs`);
  console.log(`Prometheus metrics available at: http://localhost:${port}/metrics`);
  console.log(`Health check available at: http://localhost:${port}/health`);
}
bootstrap();
