import type { CSSProperties } from "react";
import type { Column } from "../api/tasks";

const CUSTOM_TONES = ["#ffc857", "#ff8a8a", "#c79bff", "#ffa45c", "#7be0ff", "#f59bd0"];

const USER_TONES = [
  "#8aa4ff",
  "#5ee6a8",
  "#ffc857",
  "#ff8a8a",
  "#c79bff",
  "#7be0ff",
  "#ffa45c",
  "#f59bd0",
];

export function columnTone(column: Pick<Column, "id" | "kind">): string {
  switch (column.kind) {
    case "BACKLOG":
      return "#8aa4ff";
    case "IN_PROGRESS":
      return "#08f0ff";
    case "DONE":
      return "#5ee6a8";
    default:
      return CUSTOM_TONES[column.id % CUSTOM_TONES.length] ?? "#ffc857";
  }
}

export function userTone(userId: number): string {
  return USER_TONES[Math.abs(userId) % USER_TONES.length] ?? "#8aa4ff";
}

export const toneStyle = (color: string): CSSProperties => ({ "--tone": color }) as CSSProperties;
