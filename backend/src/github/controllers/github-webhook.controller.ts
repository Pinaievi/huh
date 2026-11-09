import {
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  type RawBodyRequest,
} from "@nestjs/common";
import type { Request } from "express";
import { Public } from "src/shared/decorators/public.decorator.js";
import { GithubWebhookService } from "../services/github-webhook.service.js";
import { headerValue } from "../utils/index.js";

@Controller("github")
export class GithubWebhookController {
  constructor(private readonly webhookService: GithubWebhookService) {}

  @Public()
  @Post("webhook")
  @HttpCode(HttpStatus.OK)
  handle(
    @Req() request: RawBodyRequest<Request>,
    @Headers("x-hub-signature-256") signature?: string | string[],
    @Headers("x-github-event") event?: string | string[],
  ) {
    return this.webhookService.handle(
      request.rawBody,
      headerValue(signature),
      headerValue(event),
    );
  }
}
