import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, X } from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { ConfirmModal } from "./ConfirmModal";
import { updateGarment } from "../services/api";
import type { Garment } from "../types";

interface GarmentSelectProps {
  garments: Garment[];
  value: string;
  onChange: (value: string) => void;
  onDeleted: (deleted: Garment) => void;
  onError?: (message: string) => void;
  placeholder?: string;
  required?: boolean;
  className?: string;
}

export function GarmentSelect({
  garments,
  value,
  onChange,
  onDeleted,
  onError,
  placeholder = "Choose garment…",
  required = false,
  className = "",
}: GarmentSelectProps) {
  const { user } = useAuth();
  const canDelete = user?.role === "ADMIN";
  const [open, setOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Garment | null>(null);
  const [deleting, setDeleting] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await updateGarment(deleteTarget.id, { active: false });
      const deleted = deleteTarget;
      setDeleteTarget(null);
      if (value === deleted.name) {
        onChange("");
      }
      onDeleted(deleted);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Unable to delete garment";
      onError?.(msg);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {required && (
        <input
          tabIndex={-1}
          aria-hidden="true"
          required
          value={value}
          onChange={() => {}}
          className="pointer-events-none absolute inset-x-0 bottom-0 h-0 w-full opacity-0"
        />
      )}

      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="flex h-10 w-full items-center justify-between gap-2 rounded-xl border border-[#E0D9CD] bg-[#FAF9F6] px-3 text-left text-sm font-normal text-[#132A2E] transition hover:border-[#CFC5B5] focus:border-[#0F766E] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]/15"
      >
        <span className={`truncate ${value ? "text-[#132A2E]" : "text-[#849598]"}`}>
          {value || placeholder}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[#64787B] transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className="absolute left-0 right-0 top-[calc(100%+4px)] z-40 max-h-60 overflow-y-auto rounded-xl border border-[#E6E0D6] bg-white p-1.5 shadow-xl"
        >
          {placeholder && (
            <button
              type="button"
              role="option"
              aria-selected={value === ""}
              onClick={() => {
                onChange("");
                setOpen(false);
              }}
              className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-sm transition ${
                value === ""
                  ? "bg-[#E8F5F3]/70 font-medium text-[#0E5A54]"
                  : "text-[#738689] hover:bg-[#FAF9F6]"
              }`}
            >
              <span>{placeholder}</span>
              {value === "" && <Check className="h-3.5 w-3.5 shrink-0 text-[#0F766E]" />}
            </button>
          )}

          {garments.map((item) => {
            const selected = item.name === value;
            return (
              <div
                key={item.id}
                role="option"
                aria-selected={selected}
                className={`group flex items-center gap-1 rounded-lg transition ${
                  selected ? "bg-[#E8F5F3]/80" : "hover:bg-[#FAF9F6]"
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    onChange(item.name);
                    setOpen(false);
                  }}
                  className={`flex min-w-0 flex-1 items-center gap-2 px-2.5 py-2 text-left text-sm ${
                    selected ? "font-semibold text-[#0E5A54]" : "font-normal text-[#132A2E]"
                  }`}
                >
                  {selected && <Check className="h-3.5 w-3.5 shrink-0 text-[#0F766E]" />}
                  <span className="truncate">{item.name}</span>
                </button>

                {canDelete && (
                  <button
                    type="button"
                    aria-label={`Delete ${item.name}`}
                    title={`Delete ${item.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpen(false);
                      setDeleteTarget(item);
                    }}
                    className="mr-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[#849598] transition hover:bg-rose-50 hover:text-rose-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            );
          })}

          {!garments.length && (
            <p className="px-3 py-3 text-center text-xs text-[#738689]">No garments available.</p>
          )}
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={`Delete garment "${deleteTarget?.name ?? ""}"?`}
        description="This removes it from garment dropdown lists. Existing orders, designs, and measurements remain safe, and you can restore it anytime by adding the same name again."
        confirmLabel="Delete garment"
        tone="danger"
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}
