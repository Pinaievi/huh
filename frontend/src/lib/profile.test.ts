import { describe, expect, it } from "vitest";
import {
  detailsChanges,
  displayName,
  initial,
  memberSince,
  validateDetails,
  validatePassword,
} from "./profile";

const user = { username: "Maria", email: "maria@demo.io" };

describe("validateDetails", () => {
  it("accepts a valid profile", () => {
    expect(validateDetails({ username: "Maria", email: "maria@demo.io" })).toEqual({});
  });

  it("flags a short name and a bad email", () => {
    expect(validateDetails({ username: " ab ", email: "nope" })).toEqual({
      username: "Name must be at least 3 characters long",
      email: "Invalid email address",
    });
  });
});

describe("detailsChanges", () => {
  it("returns nothing when the values match the profile", () => {
    expect(detailsChanges(user, { username: " Maria ", email: "MARIA@demo.io" })).toEqual({});
  });

  it("returns only the fields that changed", () => {
    expect(detailsChanges(user, { username: "Maria K", email: "maria@demo.io" })).toEqual({ username: "Maria K" });
    expect(detailsChanges(user, { username: "Maria", email: "new@demo.io" })).toEqual({ email: "new@demo.io" });
  });

  it("treats a missing name as empty", () => {
    expect(detailsChanges({ username: null, email: "a@b.co" }, { username: "Anna", email: "a@b.co" })).toEqual({
      username: "Anna",
    });
  });
});

describe("validatePassword", () => {
  it("accepts a proper change", () => {
    expect(validatePassword({ oldPassword: "secret1", newPassword: "secret2", confirm: "secret2" })).toEqual({});
  });

  it("flags every problem", () => {
    expect(validatePassword({ oldPassword: "", newPassword: "123", confirm: "1234" })).toEqual({
      oldPassword: "Enter your current password",
      newPassword: "Password must be at least 6 characters long",
      confirm: "Passwords do not match",
    });
  });

  it("rejects reusing the current password", () => {
    expect(validatePassword({ oldPassword: "secret1", newPassword: "secret1", confirm: "secret1" })).toEqual({
      newPassword: "The new password must differ from the current one",
    });
  });
});

describe("names", () => {
  it("falls back to the email", () => {
    expect(displayName(user)).toBe("Maria");
    expect(displayName({ username: null, email: "a@b.co" })).toBe("a@b.co");
    expect(initial({ username: null, email: "zed@b.co" })).toBe("Z");
  });

  it("formats the sign-up date", () => {
    expect(memberSince(undefined)).toBe("—");
    expect(memberSince("garbage")).toBe("—");
    expect(memberSince("2026-11-10T10:00:00Z")).toBe("November 2026");
  });
});
