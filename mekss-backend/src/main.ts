import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import * as compression from 'compression';
import helmet from 'helmet';
import { CorsIoAdapter } from './anpr/socket-io.adapter';
import { AppModule } from './app.module';
import { requestContextMiddleware } from './core/request-context';
import { isPublishedKey } from './core/signing-key';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  const config = app.get(ConfigService);
  const logger = new Logger('Bootstrap');
  const environment = config.get<string>('NODE_ENV', 'development');
  const origins = (config.get<string>('CORS_ORIGINS') || config.get<string>('FRONTEND_URL') || 'http://localhost:5173')
    .split(',').map((origin) => origin.trim()).filter(Boolean);

  // Rate limiting keys on req.ip; behind the frontend nginx that must come from X-Forwarded-For.
  // Default trusts only private/loopback hops (the docker network), so clients cannot spoof it.
  const trustProxy = config.get<string>('TRUST_PROXY', 'loopback, linklocal, uniquelocal');
  app.getHttpAdapter().getInstance().set('trust proxy', /^\d+$/.test(trustProxy) ? Number(trustProxy) : trustProxy);
  app.enableShutdownHooks();
  app.use(requestContextMiddleware);
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(compression());
  app.enableCors({
    origin: (origin, callback) => callback(null, !origin || origins.includes(origin)),
    credentials: true,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key', 'X-Request-ID', 'X-Factory-Id'],
    exposedHeaders: ['X-Request-ID', 'Content-Disposition'],
  });
  app.useWebSocketAdapter(new CorsIoAdapter(app, origins));
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));

  // The API explorer is public once nginx proxies /api/, so it is opt-in everywhere.
  if (config.get<string>('SWAGGER_ENABLED') === 'true') {
    const document = SwaggerModule.createDocument(app, new DocumentBuilder()
      .setTitle('Karoum Industrial Park API')
      .setVersion('1.0')
      .addBearerAuth()
      .build());
    SwaggerModule.setup('api/docs', app, document, { swaggerOptions: { persistAuthorization: environment !== 'production' } });
  }

  const port = Number(config.get<string>('PORT', '3000'));
  if (isPublishedKey(config.get<string>('JWT_ACCESS_SECRET') || config.get<string>('JWT_SECRET'))) {
    logger.warn('SECURITY: no private JWT_SECRET is set, so a random key kept in the database signs sessions. Set MEKSS_LOCAL_JWT_SECRET to a long random value.');
  }
  await app.listen(port, '0.0.0.0');
  logger.log(`Karoum API listening on port ${port} (${environment})`);
}

bootstrap().catch((error: unknown) => {
  // Nest may not yet have initialized its logger on boot failure.
  console.error('Unable to start Karoum API', error);
  process.exit(1);
});
