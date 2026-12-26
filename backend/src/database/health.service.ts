import { Injectable } from "@nestjs/common";
import { PrismaHealthIndicator } from "@nestjs/terminus";

import { PrismaService } from "./prisma.service.js";
import type { AppHealthCheckService } from "../health/types.js";

@Injectable()
export class PrismaHealthService implements AppHealthCheckService {
  readonly errorSeverity = "error";
  readonly name = "database";

  constructor(
    private readonly prisma: PrismaService,
    private readonly prismaHealth: PrismaHealthIndicator,
  ) {}

  check() {
    return this.prismaHealth.pingCheck(this.name, this.prisma);
  }
}
