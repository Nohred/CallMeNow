"use client";

import { useEffect, useId, useRef } from "react";
import { buttonClass, type ButtonTone } from "./styles";

/**
 * A modal confirmation built on the native <dialog> (focus trap, Esc to close
 * and an inert page come from the browser). Used to show a dry-run summary
 * before a write.
 */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  pendingLabel,
  cancelLabel = "Keep editing",
  tone = "primary",
  pending = false,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  children: React.ReactNode;
  confirmLabel: string;
  pendingLabel: string;
  cancelLabel?: string;
  tone?: ButtonTone;
  pending?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={(e) => {
        if (pending) e.preventDefault();
      }}
      className="m-auto w-[min(28rem,calc(100%-2rem))] rounded-surface bg-surface p-0 text-ink shadow-float backdrop:bg-ink/40"
    >
      <div className="p-5 sm:p-6">
        <h2 id={titleId} className="text-[1.1875rem] font-bold tracking-[-0.01em]">
          {title}
        </h2>
        <div className="mt-2 text-[0.9375rem] leading-relaxed text-ink-muted">{children}</div>
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className={buttonClass("secondary")} onClick={onClose} disabled={pending}>
            {cancelLabel}
          </button>
          <button type="button" className={buttonClass(tone)} onClick={onConfirm} disabled={pending} autoFocus>
            {pending ? pendingLabel : confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}
