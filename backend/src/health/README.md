# 🚀 Health Check & Monitoring Standard

This project implements a health check with tiers strategy based on [NestJS Terminus](https://docs.nestjs.com/recipes/terminus).

It adds a "warning" status alongside "ok" and "error", as unavailable third-party services such as OpenAI API do not always mean our application cannot operate at all. Its capabilities are degraded and we want the health check to report it too.

---

## Health Check Probes

We expose two primary endpoints. **Never expose these routes to the public internet.**

### `GET /api/health/live` (Liveness)
* **Purpose:** Tells the container orchestrator if the process has crashed or deadlocked.
* **Logic:** Returns `200` immediately if the Node.js event loop is responsive.
* **Action on Failure:** Orchestrator should restart the application automatically.
* **Alerting:** Critical error. Should be reported to the team.

### `GET /api/health/ready` (Readiness)
* **Purpose:** Tells the load balancer if the container should receive traffic.
* **Logic:** Checks all critical and non-critical dependencies.
* **Action on Failure:** ALB stops routing traffic to this specific container.
* **Alerting:** **CRITICAL**. Should be reported to the team.

For the exact responses, refer to the [OpenAPI spec](../../docs/openapi.yaml).

## Developer Guide: Adding Checks

Use [../database/health.service.ts] as an example for adding a health check to other services. Select the right severity level. The rule of thumb: if the service should not operate without this dependency working, it's an "error" level; otherwise use "warn".

## Infrastructure & Alerting

### Security: Restricting Access

**Prohibit public access to `/api/health/*` on the LB level.** These routes leak internal architecture details.

### Alerting Configuration

Monitor logs pushed from the application. No logs from `HealthService` or logs with status equals to "error" or "warn" should be considered as an error and trigger alerts.
