export type JsonScalar = string | number | boolean | null;

export function toJsonScalar(value: unknown): JsonScalar {
  if (value == null) {
    return null;
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (typeof value === "string") {
    if (/^\d{4}-\d{2}-\d{2}T/.test(value)) {
      const time = new Date(value).getTime();
      if (!Number.isNaN(time)) {
        return new Date(time).toISOString();
      }
    }
    return value;
  }

  if (typeof value === "number" || typeof value === "boolean") {
    return value;
  }

  return null;
}

export function sameJsonValue(left: unknown, right: unknown): boolean {
  return toJsonScalar(left) === toJsonScalar(right);
}
