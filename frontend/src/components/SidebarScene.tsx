import type { ReactNode } from "react";
import {
  ClipboardList,
  FileText,
  Image as ImageIcon,
  LayoutDashboard,
  Scissors,
  ShieldCheck,
  Store,
  UserCheck,
  Users,
  Wallet,
} from "lucide-react";

type SceneKey =
  | "dashboard"
  | "customers"
  | "orders"
  | "production"
  | "designs"
  | "payments"
  | "bills"
  | "shops"
  | "masters"
  | "users";

function resolveScene(pathname: string): SceneKey {
  if (pathname.startsWith("/customers")) return "customers";
  if (pathname.startsWith("/orders")) return "orders";
  if (pathname.startsWith("/production")) return "production";
  if (pathname.startsWith("/designs")) return "designs";
  if (pathname.startsWith("/payments")) return "payments";
  if (pathname.startsWith("/bills")) return "bills";
  if (pathname.startsWith("/shops")) return "shops";
  if (pathname.startsWith("/masters")) return "masters";
  if (pathname.startsWith("/users")) return "users";
  return "dashboard";
}

const COMPACT_ICONS: Record<SceneKey, ReactNode> = {
  dashboard: <LayoutDashboard className="h-[18px] w-[18px] scene-float" />,
  customers: <Users className="h-[18px] w-[18px] scene-float" />,
  orders: <ClipboardList className="h-[18px] w-[18px] scene-float" />,
  production: <Scissors className="h-[18px] w-[18px] scene-snip" />,
  designs: <ImageIcon className="h-[18px] w-[18px] scene-float" />,
  payments: <Wallet className="h-[18px] w-[18px] scene-float" />,
  bills: <FileText className="h-[18px] w-[18px] scene-float" />,
  shops: <Store className="h-[18px] w-[18px] scene-float" />,
  masters: <UserCheck className="h-[18px] w-[18px] scene-float" />,
  users: <ShieldCheck className="h-[18px] w-[18px] scene-shield" />,
};

function renderSceneSvg(scene: SceneKey) {
  switch (scene) {
    case "dashboard":
      return (
        <svg viewBox="0 0 130 82" className="h-full w-full" aria-hidden="true">
          <rect x="64" y="12" width="56" height="44" rx="6" fill="rgba(255,255,255,0.08)" stroke="#9CC0C5" strokeWidth="1.3" />
          <rect x="74" y="34" width="8" height="16" rx="2" fill="#5EEAD4" className="scene-bar-1" />
          <rect x="88" y="25" width="8" height="25" rx="2" fill="#E5C89E" className="scene-bar-2" />
          <rect x="102" y="19" width="8" height="31" rx="2" fill="#0F766E" stroke="#9CC0C5" strokeWidth="0.9" className="scene-bar-3" />
          <line x1="70" y1="50" x2="114" y2="50" stroke="rgba(255,255,255,0.3)" strokeWidth="1.1" />
          <g className="scene-nod">
            <circle cx="30" cy="24" r="9" fill="#E5C89E" />
            <path d="M21 22 Q30 12 39 22" fill="#10343B" />
          </g>
          <path d="M16 74 V44 Q16 36 30 36 Q44 36 44 44 V74 Z" fill="#0F766E" stroke="#9CC0C5" strokeWidth="1.2" />
          <path d="M26 36 L30 48 L34 36" fill="#F7F5F0" />
          <path d="M23 38 V55 M37 38 V55" stroke="#E5C89E" strokeWidth="1.8" strokeDasharray="3 2" strokeLinecap="round" />
          <g className="scene-point">
            <line x1="36" y1="46" x2="66" y2="33" stroke="#E5C89E" strokeWidth="2.4" strokeLinecap="round" />
            <circle cx="67" cy="32.5" r="2.5" fill="#E5C89E" className="scene-glow" />
          </g>
        </svg>
      );

    case "customers":
      return (
        <svg viewBox="0 0 130 82" className="h-full w-full" aria-hidden="true">
          <circle cx="48" cy="24" r="9" fill="#D5E6E8" />
          <path d="M32 74 V44 Q32 36 48 36 Q64 36 64 44 V74 Z" fill="rgba(255,255,255,0.12)" stroke="#9CC0C5" strokeWidth="1.3" />
          <circle cx="90" cy="27" r="7.5" fill="#E5C89E" className="scene-nod" />
          <path d="M78 74 V46 Q78 39 90 39 Q102 39 102 46 V74 Z" fill="#0F766E" stroke="#9CC0C5" strokeWidth="1.1" />
          <path d="M30 53 Q48 61 66 53 T82 51" fill="none" stroke="rgba(229,200,158,0.28)" strokeWidth="3" strokeLinecap="round" />
          <path d="M30 53 Q48 61 66 53 T82 51" fill="none" stroke="#E5C89E" strokeWidth="2.6" strokeDasharray="6 4" strokeLinecap="round" className="scene-tape" />
          <g className="scene-float">
            <rect x="10" y="14" width="28" height="16" rx="4" fill="#C2955B" opacity="0.25" stroke="#E5C89E" strokeWidth="1" />
            <text x="24" y="25" textAnchor="middle" fill="#E5C89E" fontSize="8" fontWeight="700">42 cm</text>
          </g>
        </svg>
      );

    case "orders":
      return (
        <svg viewBox="0 0 130 82" className="h-full w-full" aria-hidden="true">
          <circle cx="32" cy="24" r="9" fill="#E5C89E" className="scene-nod" />
          <path d="M18 74 V44 Q18 36 32 36 Q46 36 46 44 V74 Z" fill="#0F766E" stroke="#9CC0C5" strokeWidth="1.2" />
          <path d="M25 38 V54 M39 38 V54" stroke="#E5C89E" strokeWidth="1.6" strokeDasharray="3 2" />
          <g>
            <rect x="58" y="16" width="44" height="54" rx="5" fill="#F7F5F0" stroke="#C2955B" strokeWidth="1.6" />
            <rect x="70" y="11" width="20" height="8" rx="3" fill="#C2955B" />
            <line x1="66" y1="30" x2="90" y2="30" stroke="#0F766E" strokeWidth="2" strokeLinecap="round" className="scene-line" />
            <line x1="66" y1="40" x2="94" y2="40" stroke="#64787B" strokeWidth="1.8" strokeLinecap="round" className="scene-line-2" />
            <line x1="66" y1="50" x2="86" y2="50" stroke="#64787B" strokeWidth="1.8" strokeLinecap="round" className="scene-line" />
            <circle cx="91" cy="59" r="5" fill="#059669" className="scene-glow" />
            <path d="M88.5 59 L90.3 60.8 L93.8 57" fill="none" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          </g>
          <g className="scene-pencil">
            <rect x="92" y="24" width="5" height="22" rx="1.5" fill="#C2955B" stroke="#0A2227" strokeWidth="0.6" />
            <polygon points="92,46 97,46 94.5,51" fill="#F7F5F0" />
          </g>
        </svg>
      );

    case "production":
      return (
        <svg viewBox="0 0 130 82" className="h-full w-full" aria-hidden="true">
          <rect x="14" y="59" width="102" height="5" rx="2.5" fill="rgba(255,255,255,0.16)" />
          <path d="M18 55 H108" stroke="#E5C89E" strokeWidth="2.2" strokeDasharray="6 5" strokeLinecap="round" className="scene-seam" />
          <path d="M92 59 V24 Q92 16 82 16 H52 Q44 16 44 24 V32" fill="none" stroke="#9CC0C5" strokeWidth="5" strokeLinecap="round" />
          <rect x="86" y="20" width="14" height="10" rx="3" fill="#C2955B" />
          <path d="M36 51 H52" stroke="#F7F5F0" strokeWidth="2.4" strokeLinecap="round" />
          <g className="scene-needle">
            <line x1="44" y1="30" x2="44" y2="48" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
            <circle cx="44" cy="29" r="2" fill="#E5C89E" />
          </g>
          <circle cx="44" cy="54" r="3" fill="#E5C89E" className="scene-glow" />
        </svg>
      );

    case "designs":
      return (
        <svg viewBox="0 0 130 82" className="h-full w-full" aria-hidden="true">
          <rect x="16" y="12" width="44" height="56" rx="6" fill="rgba(255,255,255,0.08)" stroke="#9CC0C5" strokeWidth="1.3" />
          <path d="M46 25 L41 22 A5 5 0 0 1 35 22 L30 25 L26 32 L30 34 V56 H46 V34 L50 32 Z" fill="rgba(15,118,110,0.55)" stroke="#E5C89E" strokeWidth="1.4" strokeLinejoin="round" />
          <g className="scene-sw-l">
            <rect x="70" y="22" width="22" height="36" rx="4" fill="#0F766E" stroke="#9CC0C5" strokeWidth="1.2" />
          </g>
          <rect x="73" y="20" width="22" height="36" rx="4" fill="#F7F5F0" stroke="#CBD5E1" strokeWidth="1" />
          <g className="scene-sw-r">
            <rect x="76" y="22" width="22" height="36" rx="4" fill="#C2955B" stroke="#E5C89E" strokeWidth="1" />
          </g>
          <circle cx="84" cy="54" r="3" fill="#0A2227" stroke="#E5C89E" strokeWidth="1.3" />
        </svg>
      );

    case "payments":
      return (
        <svg viewBox="0 0 130 82" className="h-full w-full" aria-hidden="true">
          <g className="scene-coin">
            <circle cx="65" cy="24" r="11" fill="#C2955B" stroke="#E5C89E" strokeWidth="1.6" />
            <text x="65" y="27.5" textAnchor="middle" fill="#0A2227" fontSize="7.5" fontWeight="800">KWD</text>
          </g>
          <rect x="28" y="34" width="74" height="38" rx="7" fill="#0F766E" stroke="#9CC0C5" strokeWidth="1.4" />
          <path d="M28 45 H102" stroke="rgba(255,255,255,0.22)" strokeWidth="1.2" />
          <rect x="78" y="48" width="26" height="12" rx="4" fill="#10343B" stroke="#E5C89E" strokeWidth="1.3" />
          <circle cx="86" cy="54" r="2.2" fill="#E5C89E" className="scene-glow" />
          <line x1="38" y1="56" x2="62" y2="56" stroke="#5EEAD4" strokeWidth="2" strokeLinecap="round" opacity="0.6" className="scene-line" />
        </svg>
      );

    case "bills":
      return (
        <svg viewBox="0 0 130 82" className="h-full w-full" aria-hidden="true">
          <rect x="26" y="14" width="78" height="16" rx="5" fill="#10343B" stroke="#9CC0C5" strokeWidth="1.4" />
          <circle cx="92" cy="22" r="2.4" fill="#5EEAD4" className="scene-glow" />
          <g className="scene-paper">
            <rect x="38" y="25" width="54" height="46" rx="4" fill="#F7F5F0" stroke="#C2955B" strokeWidth="1.3" />
            <line x1="46" y1="36" x2="82" y2="36" stroke="#0F766E" strokeWidth="2" strokeLinecap="round" className="scene-line" />
            <line x1="46" y1="45" x2="76" y2="45" stroke="#64787B" strokeWidth="1.7" strokeLinecap="round" />
            <line x1="46" y1="53" x2="72" y2="53" stroke="#64787B" strokeWidth="1.7" strokeLinecap="round" />
            <rect x="64" y="58" width="22" height="8" rx="3" fill="#E8F5F3" stroke="#0F766E" strokeWidth="0.9" />
            <text x="75" y="64" textAnchor="middle" fill="#0F766E" fontSize="5.5" fontWeight="800">PAID</text>
          </g>
        </svg>
      );

    case "shops":
      return (
        <svg viewBox="0 0 130 82" className="h-full w-full" aria-hidden="true">
          <rect x="28" y="34" width="74" height="38" rx="3" fill="rgba(255,255,255,0.08)" stroke="#9CC0C5" strokeWidth="1.3" />
          <rect x="37" y="44" width="28" height="17" rx="2.5" fill="#E5C89E" opacity="0.35" className="scene-glow" />
          <rect x="74" y="45" width="18" height="27" rx="2" fill="#0F766E" stroke="#9CC0C5" strokeWidth="1.1" />
          <circle cx="88" cy="59" r="1.6" fill="#E5C89E" />
          <g className="scene-awning">
            <path d="M22 34 L30 18 H100 L108 34 Z" fill="#0F766E" stroke="#E5C89E" strokeWidth="1.2" />
            <path d="M22 34 a8 6 0 0 0 17 0 a8 6 0 0 0 17 0 a8 6 0 0 0 17 0 a8 6 0 0 0 17 0 a8 6 0 0 0 18 0" fill="#C2955B" />
          </g>
        </svg>
      );

    case "masters":
      return (
        <svg viewBox="0 0 130 82" className="h-full w-full" aria-hidden="true">
          <g className="scene-nod">
            <circle cx="48" cy="24" r="10" fill="#E5C89E" />
            <path d="M38 22 Q48 11 58 22" fill="#10343B" />
          </g>
          <path d="M30 74 V46 Q30 37 48 37 Q66 37 66 46 V74 Z" fill="#0F766E" stroke="#9CC0C5" strokeWidth="1.3" />
          <path d="M40 38 V58 M56 38 V58" stroke="#E5C89E" strokeWidth="2" strokeDasharray="3 2" />
          <g className="scene-snip" transform="translate(88, 38)">
            <circle cx="-6" cy="-7" r="4.5" fill="none" stroke="#E5C89E" strokeWidth="2" />
            <circle cx="-6" cy="7" r="4.5" fill="none" stroke="#E5C89E" strokeWidth="2" />
            <line x1="-2" y1="-4" x2="14" y2="6" stroke="#F7F5F0" strokeWidth="2.2" strokeLinecap="round" />
            <line x1="-2" y1="4" x2="14" y2="-6" stroke="#F7F5F0" strokeWidth="2.2" strokeLinecap="round" />
          </g>
          <circle cx="104" cy="22" r="3" fill="#5EEAD4" className="scene-glow" />
        </svg>
      );

    case "users":
      return (
        <svg viewBox="0 0 130 82" className="h-full w-full" aria-hidden="true">
          <circle cx="38" cy="30" r="8" fill="#D5E6E8" />
          <path d="M24 68 V50 Q24 42 38 42 Q52 42 52 50 V68 Z" fill="rgba(255,255,255,0.12)" stroke="#9CC0C5" strokeWidth="1.2" />
          <circle cx="92" cy="30" r="8" fill="#E5C89E" />
          <path d="M78 68 V50 Q78 42 92 42 Q106 42 106 50 V68 Z" fill="rgba(229,200,158,0.18)" stroke="#E5C89E" strokeWidth="1.2" />
          <g className="scene-shield">
            <path d="M65 16 L82 23 V40 C82 52 74 60 65 65 C56 60 48 52 48 40 V23 Z" fill="#0F766E" stroke="#E5C89E" strokeWidth="2" />
            <path d="M58 40 L63 45 L73 34" fill="none" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        </svg>
      );
  }
}

export function SidebarScene({
  pathname,
  compact = false,
}: {
  pathname: string;
  compact?: boolean;
}) {
  const scene = resolveScene(pathname);

  if (compact) {
    return (
      <div className="flex justify-center px-3 py-4 border-t border-white/10" aria-hidden="true">
        <div
          key={scene}
          className="scene-enter relative flex h-11 w-11 items-center justify-center rounded-xl border border-[#C2955B]/30 bg-white/[0.06] text-[#E5C89E]"
        >
          {COMPACT_ICONS[scene]}
          <span className="dash-live-pulse pointer-events-none absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[#E5C89E]" />
          <span className="pointer-events-none absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[#E5C89E]" />
        </div>
      </div>
    );
  }

  return (
    <div className="border-t border-white/10 px-3 py-3.5" aria-hidden="true">
      <div className="rounded-xl border border-white/10 bg-white/[0.04] px-2.5 py-2">
        <div key={scene} className="scene-enter flex h-[86px] w-full items-center justify-center">
          {renderSceneSvg(scene)}
        </div>
      </div>
    </div>
  );
}
