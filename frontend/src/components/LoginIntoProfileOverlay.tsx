import { useEffect, useState } from "react";
import { Lock, Scissors, User } from "lucide-react";

interface LoginIntoProfileOverlayProps {
  username: string;
  onDone: () => void;
}

export function LoginIntoProfileOverlay({ username, onDone }: LoginIntoProfileOverlayProps) {
  const [phase, setPhase] = useState<"ready" | "flying" | "absorb">("ready");
  const [target, setTarget] = useState({ dx: 0, dy: 0, x: window.innerWidth - 48, y: 34 });

  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      onDone();
      return;
    }

    let rafId = 0;
    let attempts = 0;
    let flyingTimer = 0;
    let absorbTimer = 0;

    function measureAndFly() {
      const avatar = document.querySelector("[data-profile-avatar]");
      if (!avatar && attempts < 10) {
        attempts += 1;
        rafId = window.requestAnimationFrame(measureAndFly);
        return;
      }

      const rect = avatar?.getBoundingClientRect();
      const x = rect ? rect.left + rect.width / 2 : window.innerWidth - (window.innerWidth >= 640 ? 140 : 36);
      const y = rect ? rect.top + rect.height / 2 : 34;
      const dx = x - window.innerWidth / 2;
      const dy = y - window.innerHeight / 2;

      setTarget({ dx, dy, x, y });
      rafId = window.requestAnimationFrame(() => {
        setPhase("flying");
      });

      flyingTimer = window.setTimeout(() => {
        setPhase("absorb");
      }, 640);

      absorbTimer = window.setTimeout(() => {
        onDone();
      }, 1020);
    }

    rafId = window.requestAnimationFrame(measureAndFly);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(flyingTimer);
      window.clearTimeout(absorbTimer);
    };
  }, [onDone]);

  const flyingStyle =
    phase === "ready"
      ? {
          transform: "translate3d(0px, 0px, 0px) scale(1) rotate(0deg)",
          borderRadius: "0px",
          opacity: 1,
        }
      : {
          transform: `translate3d(${target.dx}px, ${target.dy}px, 0px) scale(0.03) rotate(5deg)`,
          borderRadius: "999px",
          opacity: phase === "absorb" ? 0 : 0.25,
        };

  return (
    <div className="pointer-events-none fixed inset-0 z-[100] overflow-hidden" aria-hidden="true">
      {/* Whole Sign-In Page shrinking cleanly into the real header profile avatar */}
      <div
        className="flex h-full w-full items-center justify-center bg-[#F7F5F0] p-4 shadow-2xl sm:p-8"
        style={{
          ...flyingStyle,
          transformOrigin: "center center",
          transition:
            phase === "ready"
              ? "none"
              : "transform 720ms cubic-bezier(0.55, 0.03, 0.22, 1), border-radius 680ms cubic-bezier(0.55, 0.03, 0.22, 1), opacity 660ms ease-in",
          willChange: "transform, border-radius, opacity",
        }}
      >
        <div className="grid w-full max-w-4xl overflow-hidden rounded-3xl border border-[#E6E0D6] bg-white shadow-[0_24px_60px_rgba(16,52,59,0.12)] lg:grid-cols-2">
          <div className="flex flex-col justify-between bg-gradient-to-br from-[#10343B] via-[#0D2B31] to-[#0A2227] p-8 text-white sm:p-10">
            <div>
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-white/10">
                  <Scissors className="h-5 w-5 text-white" />
                </div>
                <div>
                  <h1 className="text-xl font-bold tracking-tight">Tailoring CRM</h1>
                  <p className="text-xs text-[#9CC0C5]">Tailor Shop Management</p>
                </div>
              </div>
              <h2 className="mt-8 text-2xl font-semibold leading-snug tracking-tight sm:text-3xl">
                Every order, measurement &amp; invoice in one place.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#9CC0C5]">
                Manage customers, reusable designs, master assignments, and KWD billing across all your
                tailoring branches.
              </p>
            </div>
            <div className="mt-10 flex items-center gap-2 text-xs font-medium text-[#E5C89E]">
              <span className="h-2 w-2 rounded-full bg-[#E5C89E]" />
              Opening your workspace…
            </div>
          </div>

          <div className="flex flex-col justify-center p-8 sm:p-10">
            <p className="crm-eyebrow">Welcome back</p>
            <h3 className="mt-1 text-2xl font-bold tracking-tight text-[#132A2E]">
              Sign in to your account
            </h3>
            <div className="mt-6 space-y-4 opacity-90">
              <div className="flex h-11 items-center gap-2.5 rounded-xl border border-[#E0D9CD] bg-[#FAF9F6] px-3.5 text-sm text-[#132A2E]">
                <User className="h-4 w-4 text-[#0F766E]" />
                <span>{username}</span>
              </div>
              <div className="flex h-11 items-center gap-2.5 rounded-xl border border-[#E0D9CD] bg-[#FAF9F6] px-3.5 text-sm text-[#546B6E]">
                <Lock className="h-4 w-4 text-[#0F766E]" />
                <span>••••••••</span>
              </div>
              <div className="flex h-11 items-center justify-center rounded-xl bg-[#0F766E] text-sm font-semibold text-white">
                Signing in…
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Golden-Teal portal ring ripple centered right on the real profile avatar */}
      {(phase === "flying" || phase === "absorb") && (
        <>
          <span
            className="portal-ring-expand fixed h-11 w-11 rounded-full border-2 border-[#C2955B]"
            style={{ left: `${target.x}px`, top: `${target.y}px` }}
          />
          <span
            className="portal-ring-expand fixed h-11 w-11 rounded-full border-2 border-[#0F766E]"
            style={{ left: `${target.x}px`, top: `${target.y}px`, animationDelay: "110ms" }}
          />
        </>
      )}
    </div>
  );
}
