export function formatEstimate(minutes: number | null): string {
  if (minutes === null) return "—";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

export function minutesToHoursInput(minutes: number | null): string {
  if (minutes === null) return "";
  return String(Math.round((minutes / 60) * 100) / 100);
}

export function hoursInputToMinutes(input: string): number | null | undefined {
  const text = input.trim().replace(",", ".");
  if (text === "") return null;
  const hours = Number(text);
  if (!Number.isFinite(hours) || hours < 0) return undefined;
  return Math.round(hours * 60);
}

export function formatHours(minutes: number): string {
  const hours = Math.round((minutes / 60) * 10) / 10;
  return `${hours} h`;
}
