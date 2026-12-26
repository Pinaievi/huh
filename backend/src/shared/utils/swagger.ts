import { INestApplication, Logger } from "@nestjs/common";
import { SwaggerModule } from "@nestjs/swagger";
import * as fs from "fs";
import * as path from "path";
import * as yaml from "js-yaml";

export function setupSwagger(app: INestApplication, isProduction: boolean) {
  if (isProduction) {
    return;
  }

  const logger = new Logger("Swagger");
  const swaggerFilePath = path.resolve(__dirname, "../../../docs/openapi.yaml");

  if (!fs.existsSync(swaggerFilePath)) {
    logger.warn("openapi.yaml not found, swagger is disabled");
    return;
  }

  try {
    const document = yaml.load(fs.readFileSync(swaggerFilePath, "utf8")) as any;

    SwaggerModule.setup("api/docs", app, document, {
      swaggerOptions: {
        persistAuthorization: true,
        displayRequestDuration: true,
      },
      customSiteTitle: "API Documentation",
    });

    logger.log("Swagger loaded from openapi.yaml");
  } catch (error) {
    const trace = error instanceof Error ? error.stack : String(error);
    logger.error("Failed to load openapi.yaml", trace);
  }
}
