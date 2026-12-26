import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from "@nestjs/common";
import { HealthCheckService, type HealthCheckResult } from "@nestjs/terminus";
import { PrismaHealthService } from "../database/health.service.js";
import type { AppHealthCheckService, HealthStatus } from "./types.js";

@Injectable()
export class HealthService {
  private readonly services: Record<string, AppHealthCheckService>;
  private readonly logger = new Logger(HealthService.name);

  constructor(
    private readonly health: HealthCheckService,
    private readonly prismaHealthService: PrismaHealthService,
  ) {
    this.services = {
      [this.prismaHealthService.name]: this.prismaHealthService,
    };
  }

  async ready(): Promise<
    Omit<HealthCheckResult, "status"> & { status: HealthStatus }
  > {
    let result;
    try {
      result = await this.health.check(
        Object.values(this.services).map((s) => () => s.check()),
      );
    } catch (error) {
      // When any service check returns "down", Terminus throws ServiceUnavailableException with "error" status.
      // Our implementation distinguishes warning and error states, so we intercept this exception.
      if (error instanceof ServiceUnavailableException) {
        result = error.getResponse() as HealthCheckResult;
      } else {
        throw error;
      }
    }

    let status: HealthStatus = "ok";
    if (result.error) {
      for (const serviceName of Object.keys(result.error)) {
        const severity = this.services[serviceName]?.errorSeverity;

        if (severity === "error") {
          status = "error";
          break;
        } else if (severity === "warn") {
          status = "warn";
        }
      }
    }

    const res = {
      ...result,
      status,
      probe: "readiness",
    };

    if (status === "error") {
      // Readiness probe, at normal circumstances, called by container orchestrator or load balancer.
      // While HTTP status code is utilized by infrastructure to manage application lifecycle,
      // we need this log to create alerts from it in Grafana or AWS CloudWatch, etc.
      // This ensures monitoring systems can track health check failures even when the infrastructure
      // automatically handles the unhealthy instance (e.g., removing from load balancer).
      this.logger.error(res);
      throw new ServiceUnavailableException(res);
    }

    this.logger.log(res);
    return res;
  }

  live(): HealthCheckResult {
    const res = {
      status: "ok" as const,
      details: {},
      probe: "liveness",
    };

    this.logger.log(res);
    return res;
  }
}
