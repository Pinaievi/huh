import { NestFactory } from "@nestjs/core";
import { ConsoleLogger } from "@nestjs/common";
import cookieParser from "cookie-parser";
import { json } from "express";
import type { Request } from "express";

import { AppModule } from "./app.module.js";
import { AppConfig } from "./config.js";
import { setupSwagger } from "./shared/utils/swagger.js";
import { ConfigService } from "@nestjs/config/dist/index.js";

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    rawBody: true,
    bodyParser: false,
    logger: new ConsoleLogger({
      prefix: "huh",
      timestamp: true,
      json: true,
    }),
  });
  app.use(
    json({
      limit: "25mb",
      verify: (request: Request, _response, buffer) => {
        (request as Request & { rawBody?: Buffer }).rawBody = buffer;
      },
    }),
  );
  app.use(cookieParser());

  const appConfig = app.get(AppConfig);
  app.setGlobalPrefix("api");
  const configService = app.get(ConfigService);

  const nodeEnv = configService.get<AppConfig["NODE_ENV"]>("NODE_ENV");

  setupSwagger(app, nodeEnv === "production");

  await app.listen(appConfig.PORT);
}

// eslint-disable-next-line @typescript-eslint/no-floating-promises
bootstrap();
