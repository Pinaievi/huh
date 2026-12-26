import { Prisma } from "@prisma/client";

/**
 * Postgres only overloads pg_advisory_xact_lock as (int, int) or (bigint).
 * Prisma binds JS numbers as bigint, so both keys must be cast to int.
 */
export const AdvisoryLockNamespace = {
  taskPositions: 1,
  columnPositions: 2,
  sprints: 3,
} as const;

export function lockAdvisory(
  transaction: Prisma.TransactionClient,
  namespace: number,
  key: number,
): Promise<number> {
  return transaction.$executeRaw`SELECT pg_advisory_xact_lock(${namespace}::int, ${key}::int)`;
}
