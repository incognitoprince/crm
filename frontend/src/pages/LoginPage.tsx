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

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await login(username, password, rememberMe);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sign in");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F7F5F0] p-4 sm:p-8">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-3xl border border-[#E6E0D6] bg-white shadow-[0_24px_60px_rgba(16,52,59,0.12)] lg:grid-cols-2 crm-fade">
        {/* Brand Panel */}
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

          <div className="mt-8 grid grid-cols-3 gap-3 border-t border-white/10 pt-6">
            <div>
              <p className="text-lg font-bold tabular-nums text-[#E5C89E]">4</p>
              <p className="text-[11px] text-[#9CC0C5]">Branches</p>
            </div>
            <div>
              <p className="text-lg font-bold tabular-nums text-[#E5C89E]">8</p>
              <p className="text-[11px] text-[#9CC0C5]">Order stages</p>
            </div>
            <div>
              <p className="text-lg font-bold tabular-nums text-[#E5C89E]">KWD</p>
              <p className="text-[11px] text-[#9CC0C5]">3-decimal billing</p>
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
                <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#849598]" />
                <input
                  required
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Enter your username"
                  className="h-11 w-full rounded-xl border border-[#E0D9CD] bg-[#FAF9F6] pl-10 pr-3.5 text-sm text-[#132A2E] outline-none transition placeholder:text-[#849598] focus:border-[#0F766E] focus:bg-white focus:ring-2 focus:ring-[#0F766E]/15"
                />
              </div>
            </label>

            <label className="block text-xs font-semibold text-[#465B5E]">
              Password
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#849598]" />
                <input
                  required
                  autoComplete="current-password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="h-11 w-full rounded-xl border border-[#E0D9CD] bg-[#FAF9F6] pl-10 pr-11 text-sm text-[#132A2E] outline-none transition placeholder:text-[#849598] focus:border-[#0F766E] focus:bg-white focus:ring-2 focus:ring-[#0F766E]/15"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#64787B] hover:text-[#132A2E]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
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
              {saving ? "Signing in…" : "Sign in"}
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