/**
 * Health Check Severity Levels
 *
 * WARN: Non-critical service failure - app remains functional but degraded
 *       Example: Cache down, optional API unavailable
 *
 * ERROR: Critical service failure - app cannot function properly
 *        Example: Database unreachable, required auth service down
 */
export const severityLevel = {
  WARN: 'warn',
  ERROR: 'error',
} as const;
