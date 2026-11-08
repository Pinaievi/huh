import { api } from "./client";

export interface User {
  id: number;
  username: string | null;
  email: string;
  notificationChannel: "WEB" | "TELEGRAM";
  telegramChatId: string | null;
}

export const login = (email: string, password: string) =>
  api("POST", "/auth/login", { email, password });

export const register = (username: string, email: string, password: string) =>
  api("POST", "/auth/register", { username, email, password });

export const logout = () => api("POST", "/auth/logout");

export const getMe = () => api<User>("GET", "/users/me");
