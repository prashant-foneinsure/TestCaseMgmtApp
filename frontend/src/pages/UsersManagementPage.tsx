import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Edit3,
  KeyRound,
  Loader2,
  Plus,
  Search,
  ShieldAlert,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../api/client';
import { getUsersApi } from '../api/users';
import { TopNavBar } from '../components/layout/TopNavBar';
import { ResetPasswordModal } from '../components/users/ResetPasswordModal';
import { UserFormModal } from '../components/users/UserFormModal';
import { useAuth } from '../context/AuthContext';
import type { SystemRole, UserDetailDto } from '../types/api';

export function UsersManagementPage() {
  const { user: currentUser } = useAuth();
  const isSystemAdmin = currentUser?.systemRole === 'Admin';

  const [users, setUsers] = useState<UserDetailDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<SystemRole | ''>('');
  const [activeFilter, setActiveFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [refreshNonce, setRefreshNonce] = useState(0);

  const [formModal, setFormModal] = useState<
    { kind: 'create' } | { kind: 'edit'; user: UserDetailDto } | null
  >(null);
  const [resetTarget, setResetTarget] = useState<UserDetailDto | null>(null);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === message ? null : prev));
    }, 3500);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(searchInput), 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (!isSystemAdmin) {
      setIsLoading(false);
      return;
    }

    const controller = new AbortController();
    setIsLoading(true);
    setError(null);

    getUsersApi(
      {
        search: debouncedSearch,
        systemRole: roleFilter,
        isActive:
          activeFilter === 'all' ? '' : activeFilter === 'active',
      },
      controller.signal,
    )
      .then((data) => {
        if (!controller.signal.aborted) {
          setUsers(data);
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setError(err instanceof ApiError ? err.message : 'Unable to load users.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => controller.abort();
  }, [isSystemAdmin, debouncedSearch, roleFilter, activeFilter, refreshNonce]);

  if (!isSystemAdmin) {
    return (
      <div className="flex min-h-screen flex-col bg-sand-150">
        <TopNavBar />
        <div className="flex flex-1 items-center justify-center p-6">
          <div className="max-w-md rounded-xl border border-sand-300 bg-white p-8 text-center shadow-xs">
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-600 ring-1 ring-amber-200">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <h1 className="text-sm font-semibold text-sand-900">Administrator Access Required</h1>
            <p className="mt-1.5 text-xs text-sand-700">
              Only System Administrators can list, create, or manage user accounts.
            </p>
            <Link
              to="/projects"
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-sage-600 px-4 py-2 text-xs font-medium text-white hover:bg-sage-700"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Projects</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-sand-150">
      <TopNavBar />

      {toastMessage && (
        <div
          role="status"
          className="fixed right-4 bottom-4 z-50 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-800 shadow-md"
        >
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          <span>{toastMessage}</span>
        </div>
      )}

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Link
                to="/projects"
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-sand-700 hover:bg-sand-300/60 hover:text-sand-900"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Projects</span>
              </Link>
              <span className="text-sand-500">/</span>
              <h1 className="flex items-center gap-2 text-lg font-semibold tracking-tight text-sand-900">
                <Users className="h-4 w-4 text-sage-600" />
                <span>System Users</span>
              </h1>
            </div>
            <p className="mt-1 text-xs text-sand-700">
              Manage user accounts, temporary password resets, and system administrator privileges.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setFormModal({ kind: 'create' })}
            className="inline-flex items-center gap-1.5 self-start rounded-lg bg-sage-600 px-3.5 py-2 text-xs font-medium text-white shadow-xs hover:bg-sage-700"
          >
            <Plus className="h-4 w-4" />
            <span>Create User</span>
          </button>
        </div>

        {/* Filters */}
        <div className="mb-4 flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-60 flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-sand-600" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by name, username, or email..."
              className="w-full rounded-lg border border-sand-300 bg-white py-1.5 pr-8 pl-8 text-xs text-sand-900 outline-none placeholder:text-sand-600 focus:border-sage-500 focus:ring-2 focus:ring-sage-100"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                aria-label="Clear search"
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-sand-600 hover:text-sand-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <select
            aria-label="Filter by system role"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as SystemRole | '')}
            className="rounded-lg border border-sand-300 bg-white px-3 py-1.5 text-xs text-sand-800 outline-none focus:border-sage-500 focus:ring-2 focus:ring-sage-100"
          >
            <option value="">All Roles</option>
            <option value="Admin">Admin</option>
            <option value="User">User</option>
          </select>

          <select
            aria-label="Filter by status"
            value={activeFilter}
            onChange={(e) => setActiveFilter(e.target.value as 'all' | 'active' | 'inactive')}
            className="rounded-lg border border-sand-300 bg-white px-3 py-1.5 text-xs text-sand-800 outline-none focus:border-sage-500 focus:ring-2 focus:ring-sage-100"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active Only</option>
            <option value="inactive">Inactive Only</option>
          </select>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Users Table */}
        <div className="overflow-hidden rounded-xl border border-sand-300 bg-white shadow-2xs">
          {isLoading ? (
            <div className="flex items-center justify-center py-16 text-xs text-sand-700">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-sage-600" />
              <span>Loading users...</span>
            </div>
          ) : users.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <Users className="mx-auto mb-2 h-7 w-7 text-sand-500" />
              <p className="text-sm font-medium text-sand-900">No users match your filters</p>
              <p className="mt-1 text-xs text-sand-700">
                Try clearing your filters or create a new user account.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-sand-300 bg-sand-150/80 text-[11px] font-semibold tracking-wider text-sand-700 uppercase">
                    <th className="px-4 py-2.5">User</th>
                    <th className="px-4 py-2.5">System Role</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5">Password State</th>
                    <th className="px-4 py-2.5">Projects</th>
                    <th className="px-4 py-2.5">Created</th>
                    <th className="px-4 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sand-200">
                  {users.map((u) => (
                    <tr key={u.id} className="hover:bg-sand-150/70">
                      <td className="px-4 py-3">
                        <div className="font-medium text-sand-900">
                          {u.fullName}
                          {u.id === currentUser?.id && (
                            <span className="ml-1.5 rounded bg-sage-50 px-1.5 py-0.5 text-[10px] font-medium text-sage-700">
                              You
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-sand-700">{u.email}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            u.systemRole === 'Admin'
                              ? 'bg-sage-50 text-sage-700 ring-1 ring-sage-200'
                              : 'bg-sand-200 text-sand-800 ring-1 ring-sand-300'
                          }`}
                        >
                          {u.systemRole}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            u.isActive
                              ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                              : 'bg-red-50 text-red-700 ring-1 ring-red-200'
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              u.isActive ? 'bg-emerald-500' : 'bg-red-500'
                            }`}
                          />
                          {u.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {u.mustChangePassword ? (
                          <span className="inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-amber-200">
                            Must Change Password
                          </span>
                        ) : (
                          <span className="text-[11px] text-sand-700">Configured</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-sand-700 tabular-nums">{u.projectCount}</td>
                      <td className="px-4 py-3 text-sand-700">
                        {new Date(u.createdAt).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setFormModal({ kind: 'edit', user: u })}
                            className="inline-flex items-center gap-1 rounded-md border border-sand-300 bg-white px-2.5 py-1 text-[11px] font-medium text-sand-800 hover:bg-sand-150"
                          >
                            <Edit3 className="h-3 w-3" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setResetTarget(u)}
                            className="inline-flex items-center gap-1 rounded-md border border-sand-300 bg-white px-2.5 py-1 text-[11px] font-medium text-sand-800 hover:bg-sand-150"
                          >
                            <KeyRound className="h-3 w-3" />
                            <span>Reset Password</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>

      {formModal && currentUser && (
        <UserFormModal
          mode={formModal}
          currentUserId={currentUser.id}
          onClose={() => setFormModal(null)}
          onSaved={(saved) => {
            setFormModal(null);
            showToast(
              formModal.kind === 'create'
                ? `Created user "${saved.fullName}".`
                : `Updated user "${saved.fullName}".`,
            );
            setRefreshNonce((n) => n + 1);
          }}
        />
      )}

      {resetTarget && (
        <ResetPasswordModal
          user={resetTarget}
          onClose={() => setResetTarget(null)}
          onReset={(updated) => {
            setResetTarget(null);
            showToast(`Password reset for "${updated.fullName}".`);
            setRefreshNonce((n) => n + 1);
          }}
        />
      )}
    </div>
  );
}

