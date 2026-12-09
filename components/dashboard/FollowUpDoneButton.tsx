"use client";

import { Check } from "lucide-react";
import { useFormStatus } from "react-dom";

export function FollowUpDoneButton({ label }: { label: string }) {
  const { pending } = useFormStatus();

  return (
    <button className="button button-secondary follow-ups-done" type="submit" disabled={pending} aria-label={label}>
      <Check size={16} strokeWidth={1.75} absoluteStrokeWidth aria-hidden="true" />
      {pending ? "Saving…" : "Done"}
    </button>
  );
}
