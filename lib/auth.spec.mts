import assert from "node:assert/strict";
import test from "node:test";
import { validateLogin, validatePasswordReset, validateSignup } from "./auth.ts";

test("login validation accepts a valid email and eight-character password", () => {
  assert.deepEqual(validateLogin("person@example.com", "password"), {});
});

test("signup validation requires a name and matching passwords", () => {
  assert.deepEqual(validateSignup("", "person@example.com", "password", "different"), {
    fullName: "Enter your full name.",
    confirmPassword: "Passwords do not match.",
  });
});

test("password reset validation requires eight characters and matching passwords", () => {
  assert.deepEqual(validatePasswordReset("newpassword", "newpassword"), {});
  assert.deepEqual(validatePasswordReset("short", "other"), {
    password: "Password must be at least 8 characters.",
    confirmPassword: "Passwords do not match.",
  });
});
