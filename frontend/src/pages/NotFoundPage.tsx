import { Link } from "react-router-dom";
import { Compass } from "lucide-react";

export function NotFoundPage() {
  return (
    <div className="mx-auto mt-12 max-w-md rounded-2xl border border-[#E6E0D6] bg-white p-8 text-center shadow-sm crm-fade">
      <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E8F5F3] text-[#0F766E]">
        <Compass className="h-6 w-6" />
      </div>
      <p className="crm-eyebrow">404</p>
      <h3 className="mt-1 text-xl font-bold text-[#132A2E]">Page not found</h3>
      <p className="mt-2 text-sm text-[#5D7276]">
        The page you are looking for doesn&apos;t exist or may have been moved.
      </p>
      <Link to="/" className="crm-btn-primary mt-6 px-5 py-2.5 text-xs">
        Back to workspace
      </Link>
    </div>
  );
}
