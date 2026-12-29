import type { ReactNode } from "react";
import { Inbox } from "lucide-react";

export function EmptyState({
  title,
  description,
  icon,
  action,
}: {
  title: string;
  description: string;
  icon?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#D6CEC1] bg-white px-6 py-10 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-[#E8F5F3] text-[#0F766E]">
        {icon ?? <Inbox className="h-5 w-5" />}
      </div>
      <p className="text-sm font-semibold text-[#132A2E]">{title}</p>
      <p className="mt-1 max-w-md text-xs sm:text-sm text-[#5D7276]">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
