import assert from "node:assert/strict";
import test from "node:test";
import {
  ApplicationValidationError,
  assertAppliedAtNotFuture,
  createApplicationSchema,
  updateApplicationSchema,
} from "./applications.ts";

const now = new Date("2026-10-29T12:00:00.000Z");

test("accepts an appliedAt in the past or exactly now", () => {
  assert.doesNotThrow(() => assertAppliedAtNotFuture(now, now));
  assert.doesNotThrow(() =>
    assertAppliedAtNotFuture(new Date("2026-10-28T12:00:00.000Z"), now),
  );
});

test("rejects a future appliedAt", () => {
  assert.throws(
    () => assertAppliedAtNotFuture(new Date("2026-10-29T12:00:00.001Z"), now),
    ApplicationValidationError,
  );
});

test("rejects an invalid appliedAt", () => {
  assert.throws(
    () => assertAppliedAtNotFuture(new Date("not-a-date"), now),
    ApplicationValidationError,
  );
});

test("createApplicationSchema trims text and parses the applied date", () => {
  const parsed = createApplicationSchema.parse({
    company: "  Acme  ",
    role: "  Engineer  ",
    appliedAt: "2026-10-28T12:00:00.000Z",
  });

  assert.equal(parsed.company, "Acme");
  assert.equal(parsed.role, "Engineer");
  assert.ok(parsed.appliedAt instanceof Date);
  assert.equal(parsed.status, "applied");
});

test("createApplicationSchema rejects empty fields, bad dates, and bad statuses", () => {
  assert.equal(
    createApplicationSchema.safeParse({
      company: " ",
      role: "Engineer",
      appliedAt: "2026-10-28T12:00:00.000Z",
    }).success,
    false,
  );
  assert.equal(
    createApplicationSchema.safeParse({
      company: "Acme",
      role: "Engineer",
      appliedAt: "not-a-date",
    }).success,
    false,
  );
  assert.equal(
    createApplicationSchema.safeParse({
      company: "Acme",
      role: "Engineer",
      appliedAt: "2026-10-28T12:00:00.000Z",
      status: "pending",
    }).success,
    false,
  );
});

test("updateApplicationSchema accepts partial updates", () => {
  const parsed = updateApplicationSchema.parse({ status: "interview" });
  assert.equal(parsed.status, "interview");
  assert.equal(parsed.company, undefined);
});

test("updateApplicationSchema rejects an empty update", () => {
  assert.equal(updateApplicationSchema.safeParse({}).success, false);
});

const baseApplication = {
  company: "Acme",
  role: "Engineer",
  appliedAt: "2026-10-28T12:00:00.000Z",
};

test("application details are trimmed, and empty values become null", () => {
  const parsed = createApplicationSchema.parse({
    ...baseApplication,
    jobUrl: "  https://jobs.example.com/123  ",
    location: "  Pune  ",
    salary: "",
    notes: "   ",
  });

  assert.equal(parsed.jobUrl, "https://jobs.example.com/123");
  assert.equal(parsed.location, "Pune");
  assert.equal(parsed.salary, null);
  assert.equal(parsed.notes, null);
});

test("application details are optional and accept null to clear a field", () => {
  const parsed = createApplicationSchema.parse(baseApplication);
  assert.equal(parsed.jobUrl, undefined);

  const update = updateApplicationSchema.parse({ notes: null });
  assert.equal(update.notes, null);
  assert.equal(update.status, undefined);
});

test("job URL must be an absolute http or https URL", () => {
  for (const jobUrl of ["javascript:alert(1)", "ftp://example.com", "jobs.example.com", "/careers"]) {
    assert.equal(
      createApplicationSchema.safeParse({ ...baseApplication, jobUrl }).success,
      false,
      jobUrl,
    );
  }
});

test("application details reject overlong values", () => {
  assert.equal(
    createApplicationSchema.safeParse({ ...baseApplication, location: "x".repeat(201) }).success,
    false,
  );
  assert.equal(
    createApplicationSchema.safeParse({ ...baseApplication, salary: "x".repeat(101) }).success,
    false,
  );
  assert.equal(
    createApplicationSchema.safeParse({ ...baseApplication, notes: "x".repeat(2001) }).success,
    false,
  );
  assert.equal(
    createApplicationSchema.safeParse({ ...baseApplication, notes: "x".repeat(2000) }).success,
    true,
  );
});

test("follow-up date is optional, accepts null to clear, and rejects invalid dates", () => {
  assert.equal(createApplicationSchema.parse(baseApplication).followUpOn, undefined);
  assert.equal(updateApplicationSchema.parse({ followUpOn: null }).followUpOn, null);
  assert.deepEqual(
    updateApplicationSchema.parse({ followUpOn: "2027-01-05T00:00:00.000Z" }).followUpOn,
    new Date("2027-01-05T00:00:00.000Z"),
  );
  assert.equal(updateApplicationSchema.safeParse({ followUpOn: "soon" }).success, false);
});
