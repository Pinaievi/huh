import { afterEach, describe, expect, it, vi } from "vitest";
import { api, ApiError, setSessionExpiredHandler } from "./client";

const reply = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status });

afterEach(() => {
  setSessionExpiredHandler(null);
  vi.unstubAllGlobals();
});

describe("api", () => {
  it("retries the request after a successful refresh", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(reply(401))
      .mockResolvedValueOnce(reply(201))
      .mockResolvedValueOnce(reply(200, { ok: true }));
    vi.stubGlobal("fetch", fetchMock);
    const expired = vi.fn();
    setSessionExpiredHandler(expired);

    await expect(api("GET", "/boards")).resolves.toEqual({ ok: true });
    expect(fetchMock.mock.calls.map((call) => call[0])).toEqual([
      "/api/boards",
      "/api/auth/refresh",
      "/api/boards",
    ]);
    expect(expired).not.toHaveBeenCalled();
  });

  it("reports an expired session when the refresh fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce(reply(401)).mockResolvedValueOnce(reply(401, { message: "no" })),
    );
    const expired = vi.fn();
    setSessionExpiredHandler(expired);

    await expect(api("GET", "/boards")).rejects.toBeInstanceOf(ApiError);
    expect(expired).toHaveBeenCalledTimes(1);
  });

  it("asks again when a GET succeeds with an empty body", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetchMock = vi.fn().mockResolvedValueOnce(reply(200)).mockResolvedValueOnce(reply(200, [1]));
    vi.stubGlobal("fetch", fetchMock);

    await expect(api("GET", "/boards/1/members")).resolves.toEqual([1]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({ cache: "no-store" });
  });

  it("fails instead of returning nothing when a GET stays empty", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetchMock = vi.fn().mockImplementation(async () => reply(200));
    vi.stubGlobal("fetch", fetchMock);

    await expect(api("GET", "/boards/1/members")).rejects.toMatchObject({ status: 502 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("accepts an empty answer to a change", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(reply(200));
    vi.stubGlobal("fetch", fetchMock);

    await expect(api("DELETE", "/boards/1")).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does not report an expired session for failed logins", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(reply(401, { message: "Invalid credentials" })));
    const expired = vi.fn();
    setSessionExpiredHandler(expired);

    await expect(api("POST", "/auth/login", { email: "a@b.c", password: "x" })).rejects.toMatchObject({
      status: 401,
      message: "Invalid credentials",
    });
    expect(expired).not.toHaveBeenCalled();
  });
});
