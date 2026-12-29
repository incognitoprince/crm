import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Eye, EyeOff, Lock, Scissors, User } from "lucide-react";
import { useAuth } from "../auth/AuthContext";

export function LoginPage() {
  const navigate = useNavigate();
  const { login, user } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [activeField, setActiveField] = useState<"none" | "username" | "password">("none");
  const [isTyping, setIsTyping] = useState(false);
  const [snipKey, setSnipKey] = useState(0);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  useEffect(() => {
    if (user) {
      navigate(
        user.role === "ADMIN" ? "/dashboard" : user.role === "INVOICE_CREATOR" ? "/bills" : "/orders",
        { replace: true },
      );
    }
  }, [user, navigate]);

  useEffect(() => {
    if (!isTyping) return;
    const timer = window.setTimeout(() => setIsTyping(false), 650);
    return () => window.clearTimeout(timer);
  }, [isTyping, username, password]);

  const totalChars = username.length + password.length;
  const stitchProgress = Math.min(1, totalChars / 18);
  const seamLength = 250;
  const activeNeedle = isTyping || saving;
  const needleX = 24 + stitchProgress * 224;

  const statusText = saving
    ? "Finishing stitches & opening your profile…"
    : activeField === "password"
      ? password.length > 0
        ? "Securing lockstitch…"
        : "Ready to lock your session"
      : activeField === "username"
        ? username.length > 0
          ? "Tailoring your workspace…"
          : "Enter your username to begin"
        : "Crafted for smooth shop management";

  function handleFieldChange(field: "username" | "password", value: string) {
    if (field === "username") setUsername(value);
    else setPassword(value);
    setActiveField(field);
    setIsTyping(true);
  }

  function handleTogglePassword() {
    setShowPassword((v) => !v);
    setSnipKey((k) => k + 1);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await login(username, password, rememberMe);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sign in");
      setSaving(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F7F5F0] p-4 sm:p-8">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-3xl border border-[#E6E0D6] bg-white shadow-[0_24px_60px_rgba(16,52,59,0.12)] lg:grid-cols-2 crm-fade">
        {/* Brand Panel with Interactive Tailoring Animation */}
        <div className="relative flex flex-col justify-between overflow-hidden bg-gradient-to-br from-[#10343B] via-[#0D2B31] to-[#0A2227] p-8 text-white sm:p-10">
          {/* Subtle woven fabric grid */}
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.06]"
          >
            <defs>
              <pattern id="weave" width="20" height="20" patternUnits="userSpaceOnUse">
                <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#E5C89E" strokeWidth="0.7" />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#weave)" />
          </svg>

          <div className="relative">
            <div className="flex items-center gap-3">
              <div
                key={snipKey}
                className={
                  "flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-white/10 " +
                  (snipKey > 0 ? "tailor-scissor-snip" : "")
                }
              >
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

          {/* Live Needle, Thread & Spool Tailoring Stage */}
          <div className="relative mt-8 rounded-2xl border border-white/10 bg-white/[0.04] p-4 backdrop-blur-sm">
            <svg
              viewBox="0 0 280 96"
              className="h-24 w-full overflow-visible"
              aria-hidden="true"
            >
              {/* Soft guide seam */}
              <path
                d="M 20 66 Q 85 48, 140 66 T 260 62"
                fill="none"
                stroke="rgba(255,255,255,0.16)"
                strokeWidth="2"
                strokeDasharray="6 6"
                strokeLinecap="round"
              />

              {/* Active golden running stitch progressing as you type */}
              <path
                d="M 20 66 Q 85 48, 140 66 T 260 62"
                fill="none"
                stroke="#E5C89E"
                strokeWidth="2.4"
                strokeDasharray={seamLength}
                strokeDashoffset={seamLength * (1 - stitchProgress)}
                strokeLinecap="round"
                style={{ transition: "stroke-dashoffset 280ms cubic-bezier(0.22, 1, 0.36, 1)" }}
              />

              {/* Animated dashed shimmer along stitched line when typing password */}
              {activeField === "password" && (
                <path
                  d="M 20 66 Q 85 48, 140 66 T 260 62"
                  fill="none"
                  stroke="#5EEAD4"
                  strokeWidth="1.6"
                  strokeDasharray="5 9"
                  strokeLinecap="round"
                  opacity={password.length > 0 ? 0.85 : 0.35}
                  className={activeNeedle ? "tailor-thread-flow" : ""}
                />
              )}

              {/* Rotating thread spool on the left */}
              <g
                className={activeNeedle ? "tailor-spool-spin" : ""}
                style={{ transformOrigin: "26px 28px" }}
              >
                <circle cx="26" cy="28" r="14" fill="rgba(229,200,158,0.14)" stroke="#E5C89E" strokeWidth="1.4" />
                <circle cx="26" cy="28" r="7" fill="#0F766E" stroke="#E5C89E" strokeWidth="1.2" />
                <line x1="26" y1="15" x2="26" y2="21" stroke="#E5C89E" strokeWidth="1.2" />
                <line x1="26" y1="35" x2="26" y2="41" stroke="#E5C89E" strokeWidth="1.2" />
                <line x1="13" y1="28" x2="19" y2="28" stroke="#E5C89E" strokeWidth="1.2" />
                <line x1="33" y1="28" x2="39" y2="28" stroke="#E5C89E" strokeWidth="1.2" />
              </g>

              {/* Thread flowing from spool to the moving needle eye */}
              <path
                d={`M 39 28 Q ${(39 + needleX) / 2} ${activeNeedle ? 6 : 16}, ${needleX + 10} 26`}
                fill="none"
                stroke={activeField === "password" ? "#5EEAD4" : "#E5C89E"}
                strokeWidth="1.6"
                strokeLinecap="round"
                style={{ transition: "d 260ms ease-out, stroke 240ms ease" }}
              />

              {/* Moving tailoring needle */}
              <g
                style={{
                  transform: `translateX(${needleX - 24}px)`,
                  transition: "transform 280ms cubic-bezier(0.22, 1, 0.36, 1)",
                }}
              >
                <g className={activeNeedle ? "tailor-needle-active" : "tailor-needle-idle"}>
                  {/* Needle body */}
                  <polygon points="24,62 32,20 36,21 24,62" fill="#F8FAFC" />
                  {/* Golden needle eye */}
                  <ellipse cx="33.5" cy="23.5" rx="1.2" ry="3.2" transform="rotate(14 33.5 23.5)" fill="#0D2B31" />
                  {/* Tiny stitch spark at fabric contact */}
                  {activeNeedle && (
                    <circle cx="24" cy="63" r="4" fill="#E5C89E" opacity="0.55" />
                  )}
                </g>
              </g>
            </svg>

            <div className="mt-1 flex items-center justify-between gap-2 text-xs">
              <span className="flex items-center gap-2 text-[#D5E6E8]">
                <span
                  className={
                    "h-2 w-2 rounded-full transition-colors " +
                    (activeNeedle
                      ? "bg-[#E5C89E] shadow-[0_0_8px_#E5C89E]"
                      : activeField !== "none"
                        ? "bg-teal-300"
                        : "bg-white/35")
                  }
                />
                {statusText}
              </span>
              <span className="font-semibold tabular-nums text-[#E5C89E]">
                {Math.round(stitchProgress * 100)}%
              </span>
            </div>
          </div>
        </div>

        {/* Form Panel */}
        <div className="flex flex-col justify-center p-8 sm:p-10">
          <p className="crm-eyebrow">Welcome back</p>
          <h3 className="mt-1 text-2xl font-bold tracking-tight text-[#132A2E]">
            Sign in to your account
          </h3>
          <p className="mt-1.5 text-sm text-[#5D7276]">
            Use your username and password to access Tailoring CRM.
          </p>

          {error && (
            <div
              role="alert"
              className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
            >
              {error}
            </div>
          )}

          <form onSubmit={submit} className="mt-6 space-y-4">
            <label className="block text-xs font-semibold text-[#465B5E]">
              Username
              <div className="relative mt-1.5">
                <User
                  className={
                    "pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 transition " +
                    (activeField === "username" ? "text-[#0F766E]" : "text-[#849598]")
                  }
                />
                <input
                  required
                  autoComplete="username"
                  value={username}
                  onFocus={() => setActiveField("username")}
                  onBlur={() => setActiveField((f) => (f === "username" ? "none" : f))}
                  onChange={(e) => handleFieldChange("username", e.target.value)}
                  placeholder="Enter your username"
                  className="h-11 w-full rounded-xl border border-[#E0D9CD] bg-[#FAF9F6] pl-10 pr-3.5 text-sm text-[#132A2E] outline-none transition placeholder:text-[#849598] focus:border-[#0F766E] focus:bg-white focus:ring-2 focus:ring-[#0F766E]/15"
                />
                {activeField === "username" && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute bottom-0 left-3 right-3 h-[2px] rounded-full bg-gradient-to-r from-[#0F766E] via-[#C2955B] to-[#0F766E]"
                  />
                )}
              </div>
            </label>

            <label className="block text-xs font-semibold text-[#465B5E]">
              Password
              <div className="relative mt-1.5">
                <Lock
                  className={
                    "pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 transition " +
                    (activeField === "password" ? "text-[#0F766E]" : "text-[#849598]")
                  }
                />
                <input
                  required
                  autoComplete="current-password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onFocus={() => setActiveField("password")}
                  onBlur={() => setActiveField((f) => (f === "password" ? "none" : f))}
                  onChange={(e) => handleFieldChange("password", e.target.value)}
                  placeholder="Enter your password"
                  className="h-11 w-full rounded-xl border border-[#E0D9CD] bg-[#FAF9F6] pl-10 pr-11 text-sm text-[#132A2E] outline-none transition placeholder:text-[#849598] focus:border-[#0F766E] focus:bg-white focus:ring-2 focus:ring-[#0F766E]/15"
                />
                <button
                  type="button"
                  onClick={handleTogglePassword}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#64787B] hover:text-[#132A2E]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
                {activeField === "password" && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute bottom-0 left-3 right-3 h-[2px] rounded-full bg-gradient-to-r from-[#C2955B] via-[#0F766E] to-[#C2955B]"
                  />
                )}
              </div>
            </label>

            <label className="flex cursor-pointer items-center gap-2 text-xs text-[#546B6E]">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="h-4 w-4 rounded border-[#CFC5B5] accent-[#0F766E]"
              />
              Remember me on this device
            </label>

            <button
              type="submit"
              disabled={saving}
              className="crm-btn-primary h-11 w-full text-sm"
            >
              {saving ? (
                <>
                  <Scissors className="h-4 w-4 tailor-scissor-snip" />
                  Signing in…
                </>
              ) : (
                "Sign in"
              )}
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-[#849598]">
            Protected workspace · Role-based access control
          </p>
        </div>
      </div>
    </div>
  );
}