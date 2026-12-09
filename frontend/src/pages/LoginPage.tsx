import { AlertCircle, Eye, EyeOff, FolderGit2, Loader2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import { ApiError } from '../api/client';
import { ChangePasswordModal } from '../components/auth/ChangePasswordModal';
import { useAuth } from '../context/AuthContext';

export function LoginPage() {
  const { isInitializing, isAuthenticated, mustChangePassword, login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (isInitializing) {
    return (
      <div className="flex h-screen items-center justify-center bg-sand-150">
        <Loader2 className="h-6 w-6 animate-spin text-sage-600" />
      </div>
    );
  }

  if (isAuthenticated && !mustChangePassword) {
    return <Navigate to="/projects" replace />;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const trimmedUsername = username.trim();
    if (!trimmedUsername || !password) {
      setError('Username and password are required.');
      return;
    }

    setIsSubmitting(true);
    try {
      await login({ username: trimmedUsername, password });
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Unable to reach the server. Verify the API is running.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col justify-center bg-gradient-to-b from-sand-100 via-sand-150 to-sand-200 px-4 py-12">
      {isAuthenticated && mustChangePassword && <ChangePasswordModal />}

      <div className="mx-auto w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-sage-500 to-sage-600 text-white shadow-md ring-1 ring-sage-700/20">
            <FolderGit2 className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-sand-900">
            ProjectMgmtApp
          </h1>
          <p className="mt-1 text-xs text-sand-700">
            Sign in to access your QA projects and test suites
          </p>
        </div>

        <div className="rounded-xl border border-sand-300/90 bg-white p-6 shadow-sm ring-1 ring-sand-900/5">
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label htmlFor="login-username" className="mb-1.5 block text-xs font-medium text-sand-800">
                Username
              </label>
              <input
                id="login-username"
                type="text"
                autoComplete="username"
                autoFocus
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="admin"
                className="w-full rounded-lg border border-sand-350 px-3 py-2 text-sm text-sand-900 placeholder:text-sand-600 focus:border-sage-500 focus:ring-2 focus:ring-sage-500/20 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="mb-1.5 block text-xs font-medium text-sand-800">
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-lg border border-sand-350 py-2 pr-9 pl-3 text-sm text-sand-900 placeholder:text-sand-600 focus:border-sage-500 focus:ring-2 focus:ring-sage-500/20 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute inset-y-0 right-0 flex items-center pr-2.5 text-sand-600 hover:text-sand-700"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-sage-600 px-4 py-2 text-sm font-medium text-white shadow-xs hover:bg-sage-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Signing in...</span>
                </>
              ) : (
                <span>Sign In</span>
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
