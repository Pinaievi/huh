import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Response, Request } from "express";

@Injectable()
export class CookieService {
  constructor(private readonly configService: ConfigService) {}

  setCookie(response: Response, name: string, token: string, maxAge?: number) {
    const isProduction =
      this.configService.get<string>("NODE_ENV") === "production";
    response.cookie(name, token, {
      httpOnly: true,
      domain: isProduction
        ? this.configService.get<string>("COOKIE_DOMAIN")
        : undefined,
      secure: isProduction,
      sameSite: "lax",
      maxAge: maxAge || 60 * 60 * 1000,
    });
  }

  getCookie(request: Request, name: string): string | undefined {
    return request.cookies ? request.cookies[name] : undefined;
  }

  clearCookie(response: Response, name: string) {
    const isProduction =
      this.configService.get<string>("NODE_ENV") === "production";
    response.clearCookie(name, {
      httpOnly: true,
      domain: isProduction
        ? this.configService.get<string>("COOKIE_DOMAIN")
        : undefined,
      secure: isProduction,
      sameSite: "lax",
    });
  }
}
