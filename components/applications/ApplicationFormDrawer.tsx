"use client";

import { useEffect, useRef, useState } from "react";
import { Trash2, X } from "lucide-react";
import {
  createApplicationAction,
  deleteApplicationAction,
  updateApplicationAction,
} from "@/app/(workspace)/applications/actions";

export type ApplicationFormData = {
  id?: string;
  company: string;
  role: string;
  appliedAt: string;
  status: "applied" | "screening" | "interview" | "offer" | "rejected" | "withdrawn";
  followUpOn: string;
  jobUrl: string;
  location: string;
  salary: string;
  notes: string;
};

type ApplicationFormDrawerProps = {
  onClose: () => void;
  mode: "create" | "edit";
  initialData?: ApplicationFormData;
  onSuccess?: () => void;
};

const emptyForm: ApplicationFormData = {
  company: "",
  role: "",
  appliedAt: "",
  status: "applied",
  followUpOn: "",
  jobUrl: "",
  location: "",
  salary: "",
  notes: "",
};

const detailFields = [
  { key: "jobUrl", label: "Job URL", maxLength: 2048, type: "url" },
  { key: "location", label: "Location", maxLength: 200, type: "text" },
  { key: "salary", label: "Salary", maxLength: 100, type: "text" },
] as const;

const statusOptions = [
  { value: "applied", label: "Applied" },
  { value: "screening", label: "Screening" },
  { value: "interview", label: "Interview" },
  { value: "offer", label: "Offer" },
  { value: "rejected", label: "Rejected" },
  { value: "withdrawn", label: "Withdrawn" },
];

const focusableSelector =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function ApplicationFormDrawer({
  onClose,
  mode,
  initialData,
  onSuccess,
}: ApplicationFormDrawerProps) {
  const [formData, setFormData] = useState<ApplicationFormData>(
    mode === "edit" && initialData ? initialData : emptyForm,
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const drawerRef = useRef<HTMLDivElement>(null);
  const firstInputRef = useRef<HTMLInputElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const trigger = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    firstInputRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onCloseRef.current();
        return;
      }

      if (event.key !== "Tab") {
        return;
      }

      const focusable = drawerRef.current?.querySelectorAll<HTMLElement>(focusableSelector);
      if (!focusable || focusable.length === 0) {
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      trigger?.focus();
    };
  }, []);

  const validate = () => {
    const newErrors: Record<string, string> = {};

    if (!formData.company.trim()) {
      newErrors.company = "Company is required";
    } else if (formData.company.trim().length > 200) {
      newErrors.company = "Company must be 200 characters or less";
    }

    if (!formData.role.trim()) {
      newErrors.role = "Role is required";
    } else if (formData.role.trim().length > 200) {
      newErrors.role = "Role must be 200 characters or less";
    }

    if (!formData.appliedAt) {
      newErrors.appliedAt = "Applied date is required";
    } else {
      const selectedDate = new Date(formData.appliedAt + "T00:00:00.000Z");
      const now = new Date();
      const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
      if (selectedDate > today) {
        newErrors.appliedAt = "Applied date cannot be in the future";
      }
    }

    if (!["applied", "screening", "interview", "offer", "rejected", "withdrawn"].includes(formData.status)) {
      newErrors.status = "Status is required";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setIsSubmitting(true);
    const details = {
      followUpOn: formData.followUpOn,
      jobUrl: formData.jobUrl,
      location: formData.location,
      salary: formData.salary,
      notes: formData.notes,
    };
    try {
      if (mode === "create") {
        const result = await createApplicationAction({
          company: formData.company.trim(),
          role: formData.role.trim(),
          appliedAt: formData.appliedAt,
          status: formData.status,
          ...details,
        });
        if (result.error) {
          setErrors({ general: result.error });
        } else {
          onSuccess?.();
          onClose();
        }
      } else if (mode === "edit" && formData.id) {
        const result = await updateApplicationAction(formData.id, {
          company: formData.company.trim(),
          role: formData.role.trim(),
          appliedAt: formData.appliedAt,
          status: formData.status,
          ...details,
        });
        if (result.error) {
          setErrors({ general: result.error });
        } else {
          onSuccess?.();
          onClose();
        }
      }
    } catch {
      setErrors({ general: "An error occurred. Please try again." });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!formData.id) return;

    setIsSubmitting(true);
    try {
      const result = await deleteApplicationAction(formData.id);
      if (result.error) {
        setErrors({ general: result.error });
        setConfirmingDelete(false);
      } else {
        onSuccess?.();
        onClose();
      }
    } catch {
      setErrors({ general: "An error occurred. Please try again." });
      setConfirmingDelete(false);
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
        aria-labelledby="drawer-title"
      >
        <div className="drawer-header">
          <h2 id="drawer-title">{mode === "create" ? "Add application" : "Edit application"}</h2>
          <button type="button" onClick={onClose} className="drawer-close" aria-label="Close">
            <X size={20} strokeWidth={1.75} absoluteStrokeWidth aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="drawer-form" noValidate>
          {errors.general && (
            <p className="drawer-error" role="alert">
              {errors.general}
            </p>
          )}

          <div className="form-field">
            <label htmlFor="company">Company</label>
            <input
              ref={firstInputRef}
              id="company"
              type="text"
              value={formData.company}
              onChange={(e) => setFormData({ ...formData, company: e.target.value })}
              maxLength={200}
              aria-invalid={Boolean(errors.company)}
              aria-describedby={errors.company ? "company-error" : undefined}
              required
            />
            {errors.company && (
              <p id="company-error" className="field-error" role="alert">
                {errors.company}
              </p>
            )}
          </div>

          <div className="form-field">
            <label htmlFor="role">Role</label>
            <input
              id="role"
              type="text"
              value={formData.role}
              onChange={(e) => setFormData({ ...formData, role: e.target.value })}
              maxLength={200}
              aria-invalid={Boolean(errors.role)}
              aria-describedby={errors.role ? "role-error" : undefined}
              required
            />
            {errors.role && (
              <p id="role-error" className="field-error" role="alert">
                {errors.role}
              </p>
            )}
          </div>

          <div className="form-field">
            <label htmlFor="appliedAt">Applied date</label>
            <input
              id="appliedAt"
              type="date"
              value={formData.appliedAt}
              onChange={(e) => setFormData({ ...formData, appliedAt: e.target.value })}
              aria-invalid={Boolean(errors.appliedAt)}
              aria-describedby={errors.appliedAt ? "appliedAt-error" : undefined}
              required
            />
            {errors.appliedAt && (
              <p id="appliedAt-error" className="field-error" role="alert">
                {errors.appliedAt}
              </p>
            )}
          </div>

          <div className="form-field">
            <label htmlFor="status">Status</label>
            <select
              id="status"
              value={formData.status}
              onChange={(e) => setFormData({ ...formData, status: e.target.value as ApplicationFormData["status"] })}
              aria-invalid={Boolean(errors.status)}
              aria-describedby={errors.status ? "status-error" : undefined}
              required
            >
              {statusOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            {errors.status && (
              <p id="status-error" className="field-error" role="alert">
                {errors.status}
              </p>
            )}
          </div>

          <div className="form-field">
            <label htmlFor="followUpOn">
              Follow up on <span className="field-optional">(optional)</span>
            </label>
            <input
              id="followUpOn"
              type="date"
              value={formData.followUpOn}
              onChange={(e) => setFormData({ ...formData, followUpOn: e.target.value })}
              aria-describedby="followUpOn-hint"
            />
            <p id="followUpOn-hint" className="field-hint">
              {mode === "create"
                ? "Leave empty to set it from the status, like 7 days after applying."
                : "Changing the status resets this date unless you change it too. Clear it when no follow-up is needed."}
            </p>
          </div>

          {detailFields.map((field) => (
            <div className="form-field" key={field.key}>
              <label htmlFor={field.key}>
                {field.label} <span className="field-optional">(optional)</span>
              </label>
              <input
                id={field.key}
                type={field.type}
                value={formData[field.key]}
                onChange={(e) => setFormData({ ...formData, [field.key]: e.target.value })}
                maxLength={field.maxLength}
              />
            </div>
          ))}

          <div className="form-field">
            <label htmlFor="notes">
              Notes <span className="field-optional">(optional)</span>
            </label>
            <textarea
              id="notes"
              rows={4}
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              maxLength={2000}
            />
          </div>

          <div className="drawer-actions">
            <button type="button" onClick={onClose} className="button button-secondary" disabled={isSubmitting}>
              Cancel
            </button>
            <button type="submit" className="button button-primary" disabled={isSubmitting}>
              {isSubmitting ? "Saving..." : mode === "create" ? "Create application" : "Save changes"}
            </button>
          </div>

          {mode === "edit" ? (
            confirmingDelete ? (
              <div className="drawer-delete-confirm" role="group" aria-labelledby="delete-confirm-label">
                <p id="delete-confirm-label">Delete this application? This can&apos;t be undone.</p>
                <div className="drawer-actions">
                  <button
                    type="button"
                    className="button button-secondary"
                    onClick={() => setConfirmingDelete(false)}
                    disabled={isSubmitting}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="button button-danger-filled"
                    onClick={handleDelete}
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? "Deleting..." : "Delete"}
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                className="button button-danger drawer-delete"
                onClick={() => setConfirmingDelete(true)}
                disabled={isSubmitting}
              >
                <Trash2 size={16} strokeWidth={1.75} absoluteStrokeWidth aria-hidden="true" />
                Delete application
              </button>
            )
          ) : null}
        </form>
      </div>
    </div>
  );
}
