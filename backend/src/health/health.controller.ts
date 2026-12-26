import { Controller, Get } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { Public } from "../shared/decorators/public.decorator.js";

import { HealthService } from "./health.service.js";

@ApiTags("health")
@Public()
@Controller("health")
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get("ready")
  ready() {
    return this.healthService.ready();
  }

  @Get("live")
  live() {
    return this.healthService.live();
  }
}
