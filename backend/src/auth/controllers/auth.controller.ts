import { Body, Controller, Post, Req, Res } from "@nestjs/common";
import { AuthService } from "../services/auth.service";
import { ZodValidationPipe } from "nestjs-zod";
import { Request, Response } from "express";
import { CookieService } from "../services/cookie.service";
import {
  PasswordChangeDto,
  passwordChangeSchema,
} from "../dto/password-change.dto";
import { LoginDto, loginSchema } from "../dto/login.dto";
import { RegisterDto, registerSchema } from "../dto/register.dto";
import { User } from "src/shared/decorators/user.decorator";
import { Public } from "src/shared/decorators/public.decorator";

@Controller("auth")
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly cookieService: CookieService,
  ) {}

  @Post("register")
  @Public()
  async register(
    @Body(new ZodValidationPipe(registerSchema))
    dto: RegisterDto,
  ) {
    return this.authService.register(dto);
  }

  @Post("login")
  @Public()
  async login(
    @Body(new ZodValidationPipe(loginSchema))
    dto: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.authService.login(dto);

    this.cookieService.setCookie(response, "access_token", result.tokens.token);
    this.cookieService.setCookie(
      response,
      "refresh_token",
      result.tokens.refreshToken,
      7 * 24 * 60 * 60 * 1000,
    );
  }

  @Post("password/change")
  async changePassword(
    @Body(new ZodValidationPipe(passwordChangeSchema))
    dto: PasswordChangeDto,
    @User("id") userId: number,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.authService.changePassword(dto, userId);
    this.cookieService.clearCookie(response, "access_token");
    this.cookieService.clearCookie(response, "refresh_token");
  }

  @Post("refresh")
  @Public()
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const refreshToken = this.cookieService.getCookie(request, "refresh_token");

    const result = await this.authService.refreshToken(refreshToken);

    this.cookieService.setCookie(response, "access_token", result.tokens.token);
    this.cookieService.setCookie(
      response,
      "refresh_token",
      result.tokens.refreshToken,
      7 * 24 * 60 * 60 * 1000,
    );
  }

  @Post("logout")
  @Public()
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const refreshToken = this.cookieService.getCookie(request, "refresh_token");
    await this.authService.logout(refreshToken);
    this.cookieService.clearCookie(response, "access_token");
    this.cookieService.clearCookie(response, "refresh_token");
  }
}
