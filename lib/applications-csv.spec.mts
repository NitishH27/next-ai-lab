import assert from "node:assert/strict";
import test from "node:test";
import {
  IMPORT_MAX_ROWS,
  applicationKey,
  dropDuplicateRows,
  parseApplicationsCsv,
  parseCsv,
  parseImportDate,
} from "./applications-csv.ts";

const NOW = new Date("2026-12-09T10:00:00.000Z");
const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

test("parseCsv handles quotes, escaped quotes, newlines in fields, CRLF, and a BOM", () => {
  const text = '﻿a,b,c\r\n"x, y","say ""hi""","line1\nline2"\r\n1,,3';
  assert.deepEqual(parseCsv(text), [
    ["a", "b", "c"],
    ["x, y", 'say "hi"', "line1\nline2"],
    ["1", "", "3"],
  ]);
});

test("parseImportDate accepts ISO, day-first, and month-name dates", () => {
  assert.deepEqual(parseImportDate("2026-03-14"), day("2026-03-14"));
  assert.deepEqual(parseImportDate("2026/3/4"), day("2026-03-04"));
  assert.deepEqual(parseImportDate("14/03/2026"), day("2026-03-14"));
  assert.deepEqual(parseImportDate("04-03-2026"), day("2026-03-04"));
  assert.deepEqual(parseImportDate("4.3.26"), day("2026-03-04"));
  assert.deepEqual(parseImportDate("14 Mar 2026"), day("2026-03-14"));
  assert.deepEqual(parseImportDate("14-March-26"), day("2026-03-14"));
});

test("parseImportDate rejects impossible and unknown formats", () => {
  for (const value of ["", "31/02/2026", "2026-13-01", "03/14/2026", "14 Foo 2026", "yesterday", "14032026"]) {
    assert.equal(parseImportDate(value), null, value);
  }
});

test("maps aliased headers, defaults status, and keeps optional details", () => {
  const csv = [
    "Company Name,Job Title,Date Applied,Stage,Link,City,CTC,Comments,Follow-up,Source",
    "Acme,Engineer,01/12/2026,Interview,https://acme.example/jobs/1,Pune,₹20 LPA,Referred,2026-12-12,LinkedIn",
    "Globex,Designer,2026-11-20,,,,,,,",
  ].join("\n");
  const result = parseApplicationsCsv(csv, NOW);

  assert.equal(result.fatal, undefined);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.ignoredColumns, ["Source"]);
  assert.equal(result.rows.length, 2);
  assert.deepEqual(result.rows[0], {
    company: "Acme",
    role: "Engineer",
    appliedAt: day("2026-12-01"),
    status: "interview",
    followUpOn: day("2026-12-12"),
    jobUrl: "https://acme.example/jobs/1",
    location: "Pune",
    salary: "₹20 LPA",
    notes: "Referred",
  });
  assert.equal(result.rows[1].status, "applied");
  assert.equal(result.rows[1].followUpOn, undefined);
  assert.equal(result.rows[1].location, null);
});

test("reports bad rows by spreadsheet line and keeps the good ones", () => {
  const csv = [
    "Company,Role,Applied",
    ",Engineer,2026-12-01",
    "Acme,Engineer,someday",
    "",
    "Acme,Engineer,2026-12-10",
    "Acme,Engineer,2026-12-01",
  ].join("\n");
  const withStatus = "Company,Role,Applied,Status,URL\nAcme,Dev,2026-12-01,ghosted,\nAcme,Dev,2026-12-01,applied,javascript:alert(1)";

  const result = parseApplicationsCsv(csv, NOW);
  assert.deepEqual(
    result.errors.map((error) => error.line),
    [2, 3, 5],
  );
  assert.match(result.errors[0].message, /Company is required/);
  assert.match(result.errors[2].message, /future/);
  assert.equal(result.rows.length, 1);

  const statusResult = parseApplicationsCsv(withStatus, NOW);
  assert.match(statusResult.errors[0].message, /ghosted/);
  assert.match(statusResult.errors[1].message, /http/);
  assert.equal(statusResult.rows.length, 0);
});

test("whole-file problems are fatal", () => {
  assert.equal(parseApplicationsCsv("", NOW).fatal, "The file is empty.");
  assert.equal(
    parseApplicationsCsv("Company,Status\nAcme,applied", NOW).fatal,
    "Missing required column: Role, Applied date.",
  );

  const tooMany = ["Company,Role,Applied", ...Array.from({ length: IMPORT_MAX_ROWS + 1 }, () => "A,B,2026-01-01")];
  const result = parseApplicationsCsv(tooMany.join("\n"), NOW);
  assert.match(result.fatal ?? "", /at most 500/);
  assert.deepEqual(result.rows, []);
});

test("dropDuplicateRows skips rows already tracked or repeated in the file", () => {
  const { rows } = parseApplicationsCsv(
    "Company,Role,Applied\nAcme,Engineer,2026-12-01\n acme , ENGINEER ,01/12/2026\nGlobex,Designer,2026-12-01\nInitech,QA,2026-12-02",
    NOW,
  );
  const existing = [applicationKey("Globex", "Designer", day("2026-12-01"))];

  const result = dropDuplicateRows(rows, existing);
  assert.equal(result.duplicates, 2);
  assert.deepEqual(
    result.rows.map((row) => row.company),
    ["Acme", "Initech"],
  );
});

test("the downloadable template imports cleanly", async () => {
  const { readFile } = await import("node:fs/promises");
  const csv = await readFile(new URL("../public/applications-template.csv", import.meta.url), "utf8");
  const result = parseApplicationsCsv(csv, NOW);
  assert.equal(result.fatal, undefined);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.ignoredColumns, []);
  assert.equal(result.rows.length, 2);
  assert.equal(result.rows[1].notes, "Second round on Friday, bring portfolio");
});
