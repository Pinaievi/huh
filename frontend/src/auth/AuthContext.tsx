import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import * as authApi from "../api/auth";
import type { ProfileChanges, User } from "../api/auth";
import { ApiError, setSessionExpiredHandler } from "../api/client";

type Status = "loading" | "authenticated" | "anonymous";

interface AuthValue {
  status: Status;
  user: User | null;
  login(email: string, password: string): Promise<void>;
  register(username: string, email: string, password: string): Promise<void>;
  logout(): Promise<void>;
  updateProfile(changes: ProfileChanges): Promise<void>;
  /** Reads the profile again, e.g. after Telegram was linked outside the site. */
  refreshUser(): Promise<void>;
  /** Changing the password ends every session, so this signs the user out. */
  changePassword(oldPassword: string, newPassword: string): Promise<void>;
  deleteAccount(): Promise<void>;
  /** A one-off message for the sign-in page, e.g. after the password changed. */
  notice: string | null;
  clearNotice(): void;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [notice, setNotice] = useState<string | null>(null);

  const loadUser = useCallback(async () => {
    try {
      setUser(await authApi.getMe());
      setStatus("authenticated");
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401) console.error(error);
      setUser(null);
      setStatus("anonymous");
    }
  }, []);

  useEffect(() => {
    void loadUser();
  }, [loadUser]);

  useEffect(() => {
    setSessionExpiredHandler(() => {
      setUser(null);
      setStatus("anonymous");
    });
    return () => setSessionExpiredHandler(null);
  }, []);

  const value = useMemo<AuthValue>(
    () => ({
      status,
      user,
      async login(email, password) {
        await authApi.login(email, password);
        setUser(await authApi.getMe());
        setStatus("authenticated");
      },
      async register(username, email, password) {
        await authApi.register(username, email, password);
        await authApi.login(email, password);
        setUser(await authApi.getMe());
        setStatus("authenticated");
      },
      async logout() {
        await authApi.logout();
        setUser(null);
        setStatus("anonymous");
      },
      async updateProfile(changes) {
        setUser(await authApi.updateMe(changes));
      },
      async refreshUser() {
        setUser(await authApi.getMe());
      },
      async changePassword(oldPassword, newPassword) {
        await authApi.changePassword(oldPassword, newPassword);
        setNotice("Your password was changed. Sign in with the new one.");
        setUser(null);
        setStatus("anonymous");
      },
      async deleteAccount() {
        await authApi.deleteMe();
        await authApi.logout().catch(() => undefined);
        setNotice("Your account was deleted.");
        setUser(null);
        setStatus("anonymous");
      },
      notice,
      clearNotice() {
        setNotice(null);
      },
    }),
    [status, user, notice],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside <AuthProvider>");
  return value;
}
