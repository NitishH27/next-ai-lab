import {
  APPLICATION_STATUSES,
  createApplicationSchema,
  type CreateApplicationInput,
} from "./validators/applications.ts";

// PRD-016 CSV import rules, shared by the browser preview and the server action.
export const IMPORT_MAX_ROWS = 500;
// Under the 1 MB Server Action body limit, with room for multi-byte characters.
export const IMPORT_MAX_BYTES = 512 * 1024;
// shortcut: a flat per-user cap stops runaway imports; revisit if real users get near it.
export const MAX_APPLICATIONS_PER_USER = 5000;

export type ImportRowError = { line: number; message: string };

export type ApplicationsCsvResult = {
  rows: CreateApplicationInput[];
  errors: ImportRowError[];
  ignoredColumns: string[];
  // Set when the whole file is unusable; rows is then empty.
  fatal?: string;
};

type Field =
  | "company"
  | "role"
  | "appliedAt"
  | "status"
  | "followUpOn"
  | "jobUrl"
  | "location"
  | "salary"
  | "notes";

// Header names are compared lowercased with everything but letters and digits removed.
const HEADER_ALIASES: Record<string, Field> = {
  company: "company",
  companyname: "company",
  employer: "company",
  organization: "company",
  role: "role",
  title: "role",
  jobtitle: "role",
  position: "role",
  applied: "appliedAt",
  applieddate: "appliedAt",
  dateapplied: "appliedAt",
  appliedon: "appliedAt",
  appliedat: "appliedAt",
  date: "appliedAt",
  status: "status",
  stage: "status",
  followup: "followUpOn",
  followupon: "followUpOn",
  followupdate: "followUpOn",
  joburl: "jobUrl",
  url: "jobUrl",
  link: "jobUrl",
  joblink: "jobUrl",
  location: "location",
  city: "location",
  salary: "salary",
  ctc: "salary",
  compensation: "salary",
  notes: "notes",
  note: "notes",
  comments: "notes",
};

const REQUIRED_FIELDS: { field: Field; label: string }[] = [
  { field: "company", label: "Company" },
  { field: "role", label: "Role" },
  { field: "appliedAt", label: "Applied date" },
];

// RFC 4180: quoted fields may hold commas, newlines, and "" for a quote. Handles a BOM and CRLF.
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const input = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;

  for (let i = 0; i < input.length; i += 1) {
    const char = input[i];
    if (quoted) {
      if (char === '"' && input[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && input[i + 1] === "\n") i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }

  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

function utcDate(year: number, month: number, day: number): Date | null {
  const fullYear = year < 100 ? 2000 + year : year;
  const date = new Date(Date.UTC(fullYear, month - 1, day));
  // Rejects 31/02 and similar, which Date.UTC would roll over.
  return date.getUTCFullYear() === fullYear && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
    ? date
    : null;
}

// Accepts 2026-03-14, 14/03/2026 (day first; also - or .), and 14 Mar 2026 / 14-Mar-26.
export function parseImportDate(value: string): Date | null {
  const text = value.trim();
  let match = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(text);
  if (match) return utcDate(Number(match[1]), Number(match[2]), Number(match[3]));

  match = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})$/.exec(text);
  if (match) return utcDate(Number(match[3]), Number(match[2]), Number(match[1]));

  match = /^(\d{1,2})[\s-]([a-z]{3})[a-z]*,?[\s-](\d{4}|\d{2})$/i.exec(text);
  if (match) {
    const month = MONTHS.indexOf(match[2].toLowerCase());
    return month === -1 ? null : utcDate(Number(match[3]), month + 1, Number(match[1]));
  }
  return null;
}

// Same company, role, and applied day counts as the same application.
export function applicationKey(company: string, role: string, appliedAt: Date): string {
  return `${company.trim().toLowerCase()}|${role.trim().toLowerCase()}|${appliedAt.toISOString().slice(0, 10)}`;
}

export function parseApplicationsCsv(text: string, now = new Date()): ApplicationsCsvResult {
  const empty = { rows: [], errors: [], ignoredColumns: [] };
  const [header, ...body] = parseCsv(text);
  if (!header) return { ...empty, fatal: "The file is empty." };

  const columns = header.map((name) => HEADER_ALIASES[name.toLowerCase().replace(/[^a-z0-9]/g, "")]);
  const ignoredColumns = header.filter((name, index) => !columns[index] && name.trim() !== "");
  const missing = REQUIRED_FIELDS.filter(({ field }) => !columns.includes(field)).map(({ label }) => label);
  if (missing.length > 0) {
    return { ...empty, ignoredColumns, fatal: `Missing required column: ${missing.join(", ")}.` };
  }

  // Line numbers match the spreadsheet: the header is line 1. Blank lines are skipped.
  const lines = body
    .map((cells, index) => ({ cells, line: index + 2 }))
    .filter(({ cells }) => cells.some((cell) => cell.trim() !== ""));
  if (lines.length > IMPORT_MAX_ROWS) {
    return {
      ...empty,
      ignoredColumns,
      fatal: `The file has ${lines.length} rows. Import at most ${IMPORT_MAX_ROWS} at a time.`,
    };
  }

  const rows: CreateApplicationInput[] = [];
  const errors: ImportRowError[] = [];
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());

  for (const { cells, line } of lines) {
    const values: Partial<Record<Field, string>> = {};
    columns.forEach((field, index) => {
      // First matching column wins if a file repeats a header.
      if (field && values[field] === undefined) values[field] = cells[index]?.trim() ?? "";
    });

    const appliedAt = parseImportDate(values.appliedAt ?? "");
    if (!appliedAt) {
      errors.push({ line, message: "Applied date is missing or not a date like 2026-03-14 or 14/03/2026." });
      continue;
    }
    if (appliedAt.getTime() > today) {
      errors.push({ line, message: "Applied date can't be in the future." });
      continue;
    }

    let followUpOn: Date | undefined;
    if (values.followUpOn) {
      const parsed = parseImportDate(values.followUpOn);
      if (!parsed) {
        errors.push({ line, message: "Follow-up date is not a date like 2026-03-14 or 14/03/2026." });
        continue;
      }
      followUpOn = parsed;
    }

    const status = (values.status ?? "").toLowerCase() || "applied";
    if (!(APPLICATION_STATUSES as readonly string[]).includes(status)) {
      errors.push({ line, message: `Status "${values.status}" isn't one of: ${APPLICATION_STATUSES.join(", ")}.` });
      continue;
    }

    const parsed = createApplicationSchema.safeParse({
      company: values.company ?? "",
      role: values.role ?? "",
      appliedAt,
      status,
      followUpOn,
      jobUrl: values.jobUrl,
      location: values.location,
      salary: values.salary,
      notes: values.notes,
    });
    if (!parsed.success) {
      errors.push({ line, message: parsed.error.issues[0]?.message ?? "Invalid row." });
      continue;
    }
    rows.push(parsed.data);
  }

  return { rows, errors, ignoredColumns };
}

// Drops rows already in the tracker or repeated earlier in the same file.
export function dropDuplicateRows(rows: CreateApplicationInput[], existingKeys: Iterable<string>) {
  const seen = new Set(existingKeys);
  const unique: CreateApplicationInput[] = [];
  let duplicates = 0;
  for (const row of rows) {
    const key = applicationKey(row.company, row.role, row.appliedAt);
    if (seen.has(key)) {
      duplicates += 1;
    } else {
      seen.add(key);
      unique.push(row);
    }
  }
  return { rows: unique, duplicates };
}
