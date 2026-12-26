import { api } from "./client";

export type NotificationChannel = "WEB" | "TELEGRAM";

export interface User {
  id: number;
  username: string | null;
  email: string;
  notificationChannel: NotificationChannel;
  telegramChatId: string | null;
  createdAt: string;
}

export type ProfileChanges = {
  username?: string;
  email?: string;
  notificationChannel?: NotificationChannel;
};

export const login = (email: string, password: string) =>
  api("POST", "/auth/login", { email, password });

export const register = (username: string, email: string, password: string) =>
  api("POST", "/auth/register", { username, email, password });

export const logout = () => api("POST", "/auth/logout");

export const getMe = () => api<User>("GET", "/users/me");

export const updateMe = (changes: ProfileChanges) => api<User>("PATCH", "/users/me", changes);

export const changePassword = (oldPassword: string, newPassword: string) =>
  api("POST", "/auth/password/change", { oldPassword, newPassword });

export const deleteMe = () => api("DELETE", "/users/me");
