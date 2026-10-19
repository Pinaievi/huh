import { NestFactory } from '@nestjs/core';
import { ConsoleLogger } from '@nestjs/common';
import {
  DocumentBuilder,
  SwaggerModule,
  type OpenAPIObject,
} from '@nestjs/swagger';
import { cleanupOpenApiDoc } from 'nestjs-zod';

import { AppModule } from './app.module.js';
import { AppConfig } from './config.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    logger: new ConsoleLogger({
      prefix: '{$package_name$}',
      timestamp: true,
      json: true,
    }),
  });

  const appConfig = app.get(AppConfig);

  if (appConfig.NODE_ENV !== 'production') {
    const openApiConfig = new DocumentBuilder()
      .setTitle('API')
      .setDescription('HTTP API (OpenAPI/Swagger)')
      .setVersion('1.0')
      .build();
    const openApiDocument: OpenAPIObject = cleanupOpenApiDoc(
      SwaggerModule.createDocument(app, openApiConfig),
    );
    SwaggerModule.setup('docs', app, openApiDocument);
  }

  await app.listen(appConfig.PORT);
}

// eslint-disable-next-line @typescript-eslint/no-floating-promises
bootstrap();
