import type { HealthIndicatorFunction } from "@nestjs/terminus";

import type { ObjectValues } from "../shared/types.js";
import { severityLevel } from "./constants.js";

export type SeverityLevel = ObjectValues<typeof severityLevel>;

export type HealthStatus = "ok" | SeverityLevel;

export interface AppHealthCheckService {
  name: string;
  errorSeverity: SeverityLevel;
  check: HealthIndicatorFunction;
}
