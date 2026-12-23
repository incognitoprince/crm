import { AlertTriangle, X } from "lucide-react";

interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "primary" | "danger";
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "primary",
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <button
        type="button"
        aria-label="Close confirmation dialog"
        onClick={onCancel}
        className="absolute inset-0 bg-[#0A2227]/45 backdrop-blur-[1px]"
      />
      <div className="relative w-full max-w-sm rounded-2xl border border-[#E6E0D6] bg-white p-6 shadow-2xl crm-fade">
        <button
          type="button"
          onClick={onCancel}
          aria-label="Close"
          className="absolute right-4 top-4 rounded-lg p-1 text-[#64787B] hover:bg-[#F7F5F0] hover:text-[#132A2E]"
        >
          <X className="h-4 w-4" />
        </button>
        <div
          className={
            "mb-3.5 flex h-10 w-10 items-center justify-center rounded-xl " +
            (tone === "danger" ? "bg-rose-50 text-rose-700" : "bg-[#F8F2E8] text-[#8D6531]")
          }
        >
          <AlertTriangle className="h-5 w-5" />
        </div>
        <h3 id="confirm-modal-title" className="text-base font-semibold text-[#132A2E]">
          {title}
        </h3>
        <p className="mt-1.5 text-sm leading-relaxed text-[#546B6E]">{description}</p>
        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="crm-btn-secondary px-4 py-2 text-xs"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={
              tone === "danger"
                ? "inline-flex items-center justify-center rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-rose-700 disabled:opacity-50"
                : "crm-btn-primary px-4 py-2 text-xs"
            }
          >
            {busy ? "Please wait…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
