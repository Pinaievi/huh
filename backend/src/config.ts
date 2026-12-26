import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

export enum NodeEnv {
  Development = "development",
  Production = "production",
  Test = "test",
}
@Injectable()
export class AppConfig implements AppConfig {
  constructor(private readonly config: ConfigService) {}

  get NODE_ENV(): string {
    return this.config.getOrThrow<string>("NODE_ENV", NodeEnv.Development);
  }

  get PORT(): number {
    return this.config.getOrThrow<number>("PORT", 3000);
  }
}

@Injectable()
export class DbConfig {
  constructor(private readonly config: ConfigService) {}

  get DATABASE_URL(): string {
    return this.config.getOrThrow<string>("DATABASE_URL");
  }
}

@Injectable()
export class RedisConfig {
  constructor(private readonly config: ConfigService) {}

  get REDIS_URL(): string {
    return this.config.get<string>("REDIS_URL") ?? "redis://localhost:6379";
  }
}

@Injectable()
export class TelegramConfig {
  constructor(private readonly config: ConfigService) {}

  get BOT_TOKEN(): string {
    return this.config.getOrThrow<string>("TELEGRAM_BOT_TOKEN");
  }

  get WEBHOOK_SECRET(): string | undefined {
    return this.config.get<string>("TELEGRAM_WEBHOOK_SECRET");
  }
}

@Injectable()
export class GithubConfig {
  constructor(private readonly config: ConfigService) {}

  get APP_PUBLIC_URL(): string {
    return this.config.getOrThrow<string>("APP_PUBLIC_URL").replace(/\/$/, "");
  }
}
