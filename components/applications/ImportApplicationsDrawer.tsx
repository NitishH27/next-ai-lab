"use client";

import { useRef, useState } from "react";
import { Download, X } from "lucide-react";
import { importApplicationsAction } from "@/app/(workspace)/applications/actions";
import {
  IMPORT_MAX_BYTES,
  IMPORT_MAX_ROWS,
  dropDuplicateRows,
  parseApplicationsCsv,
  type ImportRowError,
} from "@/lib/applications-csv";
import { useDrawerFocus } from "./useDrawerFocus";

type ImportApplicationsDrawerProps = {
  onClose: () => void;
  onSuccess: () => void;
  // applicationKey() of every tracked application, so the preview can flag duplicates.
  existingKeys: string[];
};

type Preview = {
  csv: string;
  ready: number;
  duplicates: number;
  errors: ImportRowError[];
  ignoredColumns: string[];
};

type Done = { imported: number; duplicates: number; invalid: number };

const MAX_LISTED_ERRORS = 20;

function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

export function ImportApplicationsDrawer({ onClose, onSuccess, existingKeys }: ImportApplicationsDrawerProps) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState<Done | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const drawerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useDrawerFocus(drawerRef, fileInputRef, onClose);

  const handleFile = async (file: File | undefined) => {
    setPreview(null);
    setError("");
    if (!file) return;

    if (file.size > IMPORT_MAX_BYTES) {
      setError(`The file is too large. Import at most ${IMPORT_MAX_ROWS} rows at a time.`);
      return;
    }

    const csv = await file.text();
    const result = parseApplicationsCsv(csv);
    if (result.fatal) {
      setError(result.fatal);
      return;
    }

    const { rows, duplicates } = dropDuplicateRows(result.rows, existingKeys);
    setPreview({
      csv,
      ready: rows.length,
      duplicates,
      errors: result.errors,
      ignoredColumns: result.ignoredColumns,
    });
  };

  const handleImport = async () => {
    if (!preview) return;

    setIsSubmitting(true);
    setError("");
    try {
      const result = await importApplicationsAction(preview.csv);
      if ("error" in result) {
        setError(result.error ?? "Failed to import applications");
      } else {
        setDone(result);
        onSuccess();
      }
    } catch {
      setError("An error occurred. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="drawer-layer">
      <div className="drawer-backdrop" onClick={onClose} aria-hidden="true" />
      <div
        ref={drawerRef}
        className="drawer-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-drawer-title"
      >
        <div className="drawer-header">
          <h2 id="import-drawer-title">Import applications</h2>
          <button type="button" onClick={onClose} className="drawer-close" aria-label="Close">
            <X size={20} strokeWidth={1.75} absoluteStrokeWidth aria-hidden="true" />
          </button>
        </div>

        <div className="drawer-form">
          {done ? (
            <>
              <div className="import-summary" role="status">
                <p className="import-summary-lead">Imported {plural(done.imported, "application")}.</p>
                {done.duplicates > 0 ? (
                  <p>Skipped {plural(done.duplicates, "duplicate")} already in your tracker.</p>
                ) : null}
                {done.invalid > 0 ? <p>Skipped {plural(done.invalid, "row")} with problems.</p> : null}
              </div>
              <div className="drawer-actions">
                <button type="button" onClick={onClose} className="button button-primary">
                  Done
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="import-intro">
                <p>
                  Upload a CSV file with a header row. Required columns: <strong>Company</strong>,{" "}
                  <strong>Role</strong>, and <strong>Applied date</strong>. Optional: Status, Follow up, Job URL,
                  Location, Salary, and Notes.
                </p>
                <a className="import-template-link" href="/applications-template.csv" download>
                  <Download size={16} strokeWidth={1.75} absoluteStrokeWidth aria-hidden="true" />
                  Download a template
                </a>
              </div>

              <div className="form-field">
                <label htmlFor="import-file">CSV file</label>
                <input
                  ref={fileInputRef}
                  id="import-file"
                  type="file"
                  accept=".csv,text/csv"
                  onChange={(e) => handleFile(e.target.files?.[0])}
                  aria-describedby="import-file-hint"
                  disabled={isSubmitting}
                />
                <p id="import-file-hint" className="field-hint">
                  Dates like 2026-03-14 or 14/03/2026 (day first). Up to {IMPORT_MAX_ROWS} rows. Rows
                  already in your tracker are skipped.
                </p>
              </div>

              {error ? (
                <p className="drawer-error" role="alert">
                  {error}
                </p>
              ) : null}

              {preview ? (
                <div className="import-summary" aria-live="polite">
                  <p className="import-summary-lead">{plural(preview.ready, "application")} ready to import.</p>
                  {preview.duplicates > 0 ? (
                    <p>{plural(preview.duplicates, "row")} already in your tracker will be skipped.</p>
                  ) : null}
                  {preview.ignoredColumns.length > 0 ? (
                    <p>Ignored columns: {preview.ignoredColumns.join(", ")}.</p>
                  ) : null}
                  {preview.errors.length > 0 ? (
                    <>
                      <p>{plural(preview.errors.length, "row")} with problems will be skipped:</p>
                      <ul className="import-errors">
                        {preview.errors.slice(0, MAX_LISTED_ERRORS).map((rowError) => (
                          <li key={rowError.line}>
                            Row {rowError.line}: {rowError.message}
                          </li>
                        ))}
                        {preview.errors.length > MAX_LISTED_ERRORS ? (
                          <li>And {preview.errors.length - MAX_LISTED_ERRORS} more…</li>
                        ) : null}
                      </ul>
                    </>
                  ) : null}
                </div>
              ) : null}

              <div className="drawer-actions">
                <button type="button" onClick={onClose} className="button button-secondary" disabled={isSubmitting}>
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleImport}
                  className="button button-primary"
                  disabled={isSubmitting || !preview || preview.ready === 0}
                >
                  {isSubmitting
                    ? "Importing..."
                    : preview && preview.ready > 0
                      ? `Import ${plural(preview.ready, "application")}`
                      : "Import"}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
