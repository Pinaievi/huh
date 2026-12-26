import type { NotificationChannel, ProfileChanges, User } from "../api/auth";

export interface DetailsValues {
  username: string;
  email: string;
}

export interface DetailsErrors {
  username?: string;
  email?: string;
}

export function validateDetails(values: DetailsValues): DetailsErrors {
  const errors: DetailsErrors = {};
  if (values.username.trim().length < 3) errors.username = "Name must be at least 3 characters long";
  if (!/^\S+@\S+\.\S+$/.test(values.email.trim())) errors.email = "Invalid email address";
  return errors;
}

/** Only the fields that differ from the saved profile, ready for PATCH /users/me. */
export function detailsChanges(
  user: Pick<User, "username" | "email">,
  values: DetailsValues,
): ProfileChanges {
  const changes: ProfileChanges = {};
  const username = values.username.trim();
  const email = values.email.trim();
  if (username !== (user.username ?? "")) changes.username = username;
  if (email.toLowerCase() !== user.email.toLowerCase()) changes.email = email;
  return changes;
}

export interface PasswordValues {
  oldPassword: string;
  newPassword: string;
  confirm: string;
}

export interface PasswordErrors {
  oldPassword?: string;
  newPassword?: string;
  confirm?: string;
}

export function validatePassword(values: PasswordValues): PasswordErrors {
  const errors: PasswordErrors = {};
  if (values.oldPassword.length < 6) errors.oldPassword = "Enter your current password";
  if (values.newPassword.length < 6) {
    errors.newPassword = "Password must be at least 6 characters long";
  } else if (values.newPassword === values.oldPassword) {
    errors.newPassword = "The new password must differ from the current one";
  }
  if (values.confirm !== values.newPassword) errors.confirm = "Passwords do not match";
  return errors;
}

export const displayName = (user: Pick<User, "username" | "email">): string =>
  user.username ?? user.email;

export const initial = (user: Pick<User, "username" | "email">): string =>
  displayName(user).charAt(0).toUpperCase();

export function memberSince(iso: string | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

export const CHANNELS: { value: NotificationChannel; title: string; text: string }[] = [
  { value: "WEB", title: "On the site", text: "Reminders and task updates appear in Synchro." },
  { value: "TELEGRAM", title: "Telegram", text: "Reminders are sent to you by the Synchro bot." },
];
