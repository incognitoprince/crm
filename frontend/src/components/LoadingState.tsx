export function LoadingState({ label = "Loading…" }: { label?: string }) {
  return (
    <div
      className="space-y-4 rounded-2xl border border-[#E6E0D6] bg-white p-6"
      role="status"
      aria-live="polite"
    >
      <div className="flex items-center gap-3">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#0F766E]/20 border-t-[#0F766E]" />
        <span className="text-sm font-medium text-[#546B6E]">{label}</span>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="h-16 animate-pulse rounded-xl bg-[#F2EFE9]" />
        <div className="h-16 animate-pulse rounded-xl bg-[#F2EFE9]" />
        <div className="h-16 animate-pulse rounded-xl bg-[#F2EFE9]" />
      </div>
    </div>
  );
}
