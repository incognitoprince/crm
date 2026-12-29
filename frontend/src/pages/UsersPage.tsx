import { useEffect, useState, type FormEvent } from "react";
import { Eye, EyeOff, KeyRound, Plus, Trash2, X } from "lucide-react";
import { ConfirmModal } from "../components/ConfirmModal";
import { ErrorState } from "../components/ErrorState";
import { createUser, deleteUser, getUsers, updateUser, type ManagedUser } from "../services/api";
import { getInitials } from "../utils/format";

const roleLabels: Record<ManagedUser["role"], string> = {
  ADMIN: "Admin",
  STAFF: "Staff",
  INVOICE_CREATOR: "Invoice Creator",
};

const roleStyles: Record<ManagedUser["role"], string> = {
  ADMIN: "bg-[#E8F5F3] text-[#0E5A54] ring-[#0F766E]/20",
  INVOICE_CREATOR: "bg-[#F8F2E8] text-[#8D6531] ring-[#C2955B]/30",
  STAFF: "bg-slate-100 text-slate-700 ring-slate-400/20",
};

export function UsersPage() {
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [form, setForm] = useState({
    name: "",
    username: "",
    password: "",
    role: "STAFF" as ManagedUser["role"],
  });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState("");
  const [passwordModal, setPasswordModal] = useState<ManagedUser | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ManagedUser | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const load = () =>
    getUsers()
      .then((r) => setUsers(r.data))
      .catch((e) => setError(e instanceof Error ? e.message : "Unable to load users"));

  useEffect(() => {
    void load();
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await createUser(form);
      setForm({ name: "", username: "", password: "", role: "STAFF" });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create user");
    } finally {
      setSaving(false);
    }
  }

  async function confirmRemove() {
    if (!deleteTarget) return;
    setError("");
    try {
      await deleteUser(deleteTarget.id);
      setDeleteTarget(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete user");
      setDeleteTarget(null);
    }
  }

  async function toggle(u: ManagedUser) {
    setError("");
    try {
      await updateUser(u.id, { active: !u.active });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update user");
    }
  }

  function resetPassword(u: ManagedUser) {
    setPasswordModal(u);
    setNewPassword("");
    setShowPassword(false);
    setError("");
  }

  async function savePassword() {
    if (!passwordModal || !newPassword) return;
    setResetting(passwordModal.id);
    setError("");
    try {
      await updateUser(passwordModal.id, { password: newPassword });
      setPasswordModal(null);
      setNewPassword("");
      setShowPassword(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to change password");
    } finally {
      setResetting("");
    }
  }

  return (
    <>
      <div className="mx-auto max-w-[1440px] space-y-5 crm-fade">
        <section>
          <p className="crm-eyebrow">Administration</p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#132A2E] sm:text-3xl">
            User management
          </h2>
          <p className="mt-1 text-sm text-[#5D7276]">
            Create accounts, assign role-based access, toggle status, and reset passwords.
          </p>
        </section>

        {error && <ErrorState message={error} />}

        <form onSubmit={submit} className="crm-card grid gap-3 rounded-2xl p-5 md:grid-cols-5">
          <input
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="Full name"
            className="h-10 px-3 text-sm"
          />
          <input
            required
            value={form.username}
            onChange={(e) => setForm({ ...form, username: e.target.value })}
            placeholder="Username"
            className="h-10 px-3 text-sm"
          />
          <input
            required
            type="password"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            placeholder="Password"
            className="h-10 px-3 text-sm"
          />
          <select
            value={form.role}
            onChange={(e) => setForm({ ...form, role: e.target.value as ManagedUser["role"] })}
            className="h-10 px-3 text-sm"
          >
            <option value="STAFF">Staff</option>
            <option value="INVOICE_CREATOR">Invoice Creator</option>
            <option value="ADMIN">Admin</option>
          </select>
          <button disabled={saving} className="crm-btn-primary h-10 px-4 text-sm">
            <Plus className="h-4 w-4" />
            {saving ? "Saving…" : "Add user"}
          </button>
        </form>

        <section className="crm-card overflow-hidden rounded-2xl">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-sm">
              <thead>
                <tr className="border-b border-[#EEE9E0] text-left text-[11px] uppercase tracking-[0.08em] text-[#64787B]">
                  <th className="px-5 py-3.5 font-semibold">User</th>
                  <th className="px-4 py-3.5 font-semibold">Username</th>
                  <th className="px-4 py-3.5 font-semibold">Access role</th>
                  <th className="px-4 py-3.5 font-semibold">Status</th>
                  <th className="px-5 py-3.5 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0ECE4]">
                {users.map((u) => (
                  <tr key={u.id} className="transition hover:bg-[#FAF9F6]">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#E8F5F3] text-xs font-bold text-[#0F766E]">
                          {getInitials(u.name)}
                        </div>
                        <span className="font-semibold text-[#132A2E]">{u.name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-medium text-[#546B6E]">{u.username}</td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${roleStyles[u.role]}`}
                      >
                        {roleLabels[u.role]}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <button
                        type="button"
                        onClick={() => void toggle(u)}
                        className={
                          "rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset transition " +
                          (u.active
                            ? "bg-emerald-50 text-emerald-700 ring-emerald-600/20 hover:bg-emerald-100"
                            : "bg-slate-100 text-slate-600 ring-slate-400/20 hover:bg-slate-200")
                        }
                      >
                        {u.active ? "Active" : "Inactive"}
                      </button>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          disabled={resetting === u.id}
                          onClick={() => resetPassword(u)}
                          className="crm-btn-secondary px-3 py-1.5 text-xs"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                          {resetting === u.id ? "Saving…" : "Password"}
                        </button>
                        {u.username.toLowerCase() === "admin" ? (
                          <span className="rounded-lg bg-[#FAF9F6] px-2.5 py-1.5 text-xs font-medium text-[#849598]">
                            Protected
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(u)}
                            className="crm-btn-danger px-3 py-1.5 text-xs"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {passwordModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A2227]/45 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-md rounded-2xl border border-[#E6E0D6] bg-white p-6 shadow-2xl crm-fade">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h4 className="text-lg font-bold text-[#132A2E]">Change password</h4>
                <p className="mt-1 text-sm text-[#5D7276]">
                  Set a new password for <strong>{passwordModal.username}</strong>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPasswordModal(null)}
                className="rounded-lg p-1 text-[#64787B] hover:bg-[#F7F5F0]"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5">
              <label className="mb-1.5 block text-xs font-semibold text-[#465B5E]">
                New password
              </label>
              <div className="relative">
                <input
                  autoFocus
                  required
                  type={showPassword ? "text" : "password"}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter new password"
                  className="h-11 w-full rounded-xl border border-[#E0D9CD] bg-[#FAF9F6] px-3 pr-11 text-sm outline-none focus:border-[#0F766E] focus:bg-white focus:ring-2 focus:ring-[#0F766E]/15"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64787B] hover:text-[#132A2E]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <p className="mt-2 text-xs text-[#738689]">
                Any password is allowed; enter at least 1 character.
              </p>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPasswordModal(null)}
                className="crm-btn-secondary px-4 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!newPassword || resetting === passwordModal.id}
                onClick={() => void savePassword()}
                className="crm-btn-primary px-4 py-2 text-xs"
              >
                {resetting === passwordModal.id ? "Saving…" : "Save password"}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={`Delete user "${deleteTarget?.username ?? ""}"?`}
        description="This permanently deletes the account and revokes access immediately. This cannot be undone."
        confirmLabel="Delete user"
        tone="danger"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void confirmRemove()}
      />
    </>
  );
}
