import { AlertCircle, Eye, EyeOff, KeyRound, Loader2, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ApiError } from '../../api/client';
import { resetUserPasswordApi } from '../../api/users';
import type { UserDetailDto } from '../../types/api';

interface ResetPasswordModalProps {
  user: UserDetailDto;
  onClose: () => void;
  onReset: (updated: UserDetailDto) => void;
}

export function ResetPasswordModal({ user, onClose, onReset }: ResetPasswordModalProps) {
  const [newTemporaryPassword, setNewTemporaryPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [mustChangePassword, setMustChangePassword] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (newTemporaryPassword.length < 8) {
      setError('Temporary password must be at least 8 characters.');
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      const updated = await resetUserPasswordApi(user.id, {
        newTemporaryPassword,
        mustChangePassword,
      });
      onReset(updated);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to reset password.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-olive-950/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reset-password-modal-title"
    >
      <div className="w-full max-w-md rounded-xl border border-sand-300 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-sand-200 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-sage-600" />
            <h2 id="reset-password-modal-title" className="text-sm font-semibold text-sand-900">
              Reset Password Ã¢â‚¬â€ {user.fullName}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-sand-600 hover:bg-sand-200 hover:text-sand-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5 text-xs">
          <p className="text-sand-700">
            Set a new temporary password for <strong className="text-sand-900">{user.username}</strong>{user.email ? <span className="text-sand-700"> ({user.email})</span> : null}.
          </p>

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
            <label htmlFor="reset-temp-password" className="mb-1 block font-medium text-sand-800">
              New Temporary Password <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <input
                id="reset-temp-password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                maxLength={128}
                value={newTemporaryPassword}
                onChange={(e) => setNewTemporaryPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="w-full rounded-lg border border-sand-300 py-2 pr-9 pl-3 text-sand-900 outline-none focus:border-sage-500 focus:ring-2 focus:ring-sage-100"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-sand-600 hover:text-sand-700"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-sand-200 bg-sand-150/70 p-3 text-sand-800">
            <input
              type="checkbox"
              checked={mustChangePassword}
              onChange={(e) => setMustChangePassword(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-sand-350 text-sage-600 focus:ring-sage-500"
            />
            <span>Force user to change password on next login</span>
          </label>

          <div className="flex items-center justify-end gap-2 border-t border-sand-200 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-sand-300 bg-white px-3.5 py-1.5 font-medium text-sand-800 hover:bg-sand-150"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sage-600 px-3.5 py-1.5 font-medium text-white hover:bg-sage-700 disabled:opacity-50"
            >
              {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Reset Password</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

