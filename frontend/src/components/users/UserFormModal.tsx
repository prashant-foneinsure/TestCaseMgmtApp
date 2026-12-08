import { AlertCircle, Eye, EyeOff, Loader2, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ApiError } from '../../api/client';
import { createUserApi, updateUserApi } from '../../api/users';
import type { SystemRole, UserDetailDto } from '../../types/api';

interface UserFormModalProps {
  mode: { kind: 'create' } | { kind: 'edit'; user: UserDetailDto };
  currentUserId: number;
  onClose: () => void;
  onSaved: (user: UserDetailDto) => void;
}

export function UserFormModal({
  mode,
  currentUserId,
  onClose,
  onSaved,
}: UserFormModalProps) {
  const isEdit = mode.kind === 'edit';
  const existing = isEdit ? mode.user : null;

  const [fullName, setFullName] = useState(existing?.fullName ?? '');
  const [email, setEmail] = useState(existing?.email ?? '');
  const [username, setUsername] = useState(existing?.username ?? '');
  const [temporaryPassword, setTemporaryPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [systemRole, setSystemRole] = useState<SystemRole>(existing?.systemRole ?? 'User');
  const [mustChangePassword, setMustChangePassword] = useState(
    existing ? existing.mustChangePassword : true,
  );
  const [isActive, setIsActive] = useState(existing ? existing.isActive : true);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isEditingSelf = isEdit && existing?.id === currentUserId;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmedName = fullName.trim();
    const trimmedUsername = username.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName) {
      setError('Full name is required.');
      return;
    }
    if (!trimmedUsername) {
      setError('Username is required.');
      return;
    }

    if (!isEdit && temporaryPassword.length < 8) {
      setError('Temporary password must be at least 8 characters.');
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      const saved = isEdit
        ? await updateUserApi(existing!.id, {
          fullName: trimmedName,
          email: trimmedEmail ? trimmedEmail : null,
          username: trimmedUsername,
          systemRole,
          isActive,
          mustChangePassword,
        })
        : await createUserApi({
          fullName: trimmedName,
          email: trimmedEmail ? trimmedEmail : null,
          username: trimmedUsername,
          temporaryPassword,
          systemRole,
          mustChangePassword,
          isActive,
        });
      onSaved(saved);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save user.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="user-form-modal-title"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <h2 id="user-form-modal-title" className="text-sm font-semibold text-slate-900">
            {isEdit ? `Edit User â€” ${existing?.fullName}` : 'Create New User'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5 text-xs">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-red-700"
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label htmlFor="user-full-name" className="mb-1 block font-medium text-slate-700">
              Full Name <span className="text-red-500">*</span>
            </label>
            <input
              id="user-full-name"
              type="text"
              required
              maxLength={150}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Jane Doe"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
          </div>
          <div>
            <label htmlFor="user-username" className="mb-1 block font-medium text-slate-700">
              Username <span className="text-red-500">*</span>
            </label>
            <input
              id="user-username"
              type="text"
              required
              maxLength={100}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="prashant"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
          </div>

          <div>
            <label htmlFor="user-email" className="mb-1 block font-medium text-slate-700">
              Email <span className="text-slate-400 font-normal">(optional)</span>
            </label>
            <input
              id="user-email"
              type="email"
              maxLength={256}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="jane.doe@company.com (optional)"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
          </div>

          {!isEdit && (
            <div>
              <label
                htmlFor="user-temp-password"
                className="mb-1 block font-medium text-slate-700"
              >
                Temporary Password <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <input
                  id="user-temp-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  maxLength={128}
                  value={temporaryPassword}
                  onChange={(e) => setTemporaryPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full rounded-lg border border-slate-200 py-2 pr-9 pl-3 text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          )}

          <div>
            <label htmlFor="user-system-role" className="mb-1 block font-medium text-slate-700">
              System Role
            </label>
            <select
              id="user-system-role"
              value={systemRole}
              onChange={(e) => setSystemRole(e.target.value as SystemRole)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            >
              <option value="User">User (Project-scoped access)</option>
              <option value="Admin">Admin (Full system administration)</option>
            </select>
          </div>

          <div className="space-y-2 rounded-lg border border-slate-100 bg-slate-50/70 p-3">
            <label className="flex cursor-pointer items-center gap-2 text-slate-700">
              <input
                type="checkbox"
                checked={mustChangePassword}
                onChange={(e) => setMustChangePassword(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>Require password change on next sign-in</span>
            </label>

            <label
              className={`flex items-center gap-2 ${isEditingSelf ? 'cursor-not-allowed text-slate-400' : 'cursor-pointer text-slate-700'
                }`}
            >
              <input
                type="checkbox"
                checked={isActive}
                disabled={isEditingSelf}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 disabled:opacity-50"
              />
              <span>
                Account is active
                {isEditingSelf ? ' (cannot deactivate yourself)' : ''}
              </span>
            </label>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{isEdit ? 'Save Changes' : 'Create User'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

