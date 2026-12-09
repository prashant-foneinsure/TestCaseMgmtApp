import {
  AlertCircle,
  Loader2,
  Settings,
  Shield,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError } from '../../api/client';
import {
  addProjectMemberApi,
  getAvailableProjectUsersApi,
  getProjectMembersApi,
  removeProjectMemberApi,
  updateProjectMemberRoleApi,
} from '../../api/projectMembers';
import { deleteProjectApi, updateProjectApi } from '../../api/projects';
import { useAuth } from '../../context/AuthContext';
import type {
  ProjectDto,
  ProjectMemberDto,
  ProjectRole,
  UserLookupDto,
} from '../../types/api';
import { PROJECT_ROLE_BADGE_CLASSES } from '../../utils/workItemBadges';

interface ProjectMembersModalProps {
  project: ProjectDto;
  onClose: () => void;
  onProjectUpdated: (updated: ProjectDto) => void;
  onProjectDeleted: () => void;
  onShowToast: (message: string) => void;
}

const PROJECT_ROLES: ProjectRole[] = ['Admin', 'QALead', 'Tester', 'Developer', 'Viewer'];

export function ProjectMembersModal({
  project,
  onClose,
  onProjectUpdated,
  onProjectDeleted,
  onShowToast,
}: ProjectMembersModalProps) {
  const { user: currentUser } = useAuth();
  const canManageProject = project.effectiveRole === 'Admin';
  const isSystemAdmin = currentUser?.systemRole === 'Admin';

  const [activeModalTab, setActiveModalTab] = useState<'members' | 'settings'>('members');

  // Members state
  const [members, setMembers] = useState<ProjectMemberDto[]>([]);
  const [availableUsers, setAvailableUsers] = useState<UserLookupDto[]>([]);
  const [isLoadingMembers, setIsLoadingMembers] = useState(true);
  const [membersError, setMembersError] = useState<string | null>(null);

  const [selectedUserId, setSelectedUserId] = useState<string>('');
  const [selectedRole, setSelectedRole] = useState<ProjectRole>('Tester');
  const [isAddingMember, setIsAddingMember] = useState(false);
  const [busyUserId, setBusyUserId] = useState<number | null>(null);

  // Project settings state
  const [code, setCode] = useState(project.code);
  const [name, setName] = useState(project.name);
  const [description, setDescription] = useState(project.description ?? '');
  const [isArchived, setIsArchived] = useState(project.isArchived);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isDeletingProject, setIsDeletingProject] = useState(false);

  const loadMembersData = useCallback(async () => {
    setIsLoadingMembers(true);
    setMembersError(null);
    try {
      const [memberList, availableList] = await Promise.all([
        getProjectMembersApi(project.id),
        canManageProject
          ? getAvailableProjectUsersApi(project.id)
          : Promise.resolve<UserLookupDto[]>([]),
      ]);
      setMembers(memberList);
      setAvailableUsers(availableList);
      setSelectedUserId((prev) => {
        if (prev && availableList.some((u) => String(u.id) === prev)) return prev;
        return availableList[0] ? String(availableList[0].id) : '';
      });
    } catch (err) {
      setMembersError(err instanceof ApiError ? err.message : 'Unable to load project members.');
    } finally {
      setIsLoadingMembers(false);
    }
  }, [project.id, canManageProject]);

  useEffect(() => {
    void loadMembersData();
  }, [loadMembersData]);

  async function handleAddMember(e: FormEvent) {
    e.preventDefault();
    if (!canManageProject || !selectedUserId) return;

    setMembersError(null);
    setIsAddingMember(true);
    try {
      const added = await addProjectMemberApi(project.id, {
        userId: Number(selectedUserId),
        role: selectedRole,
      });
      onShowToast(`Added ${added.fullName} as ${added.role}.`);
      await loadMembersData();
    } catch (err) {
      setMembersError(err instanceof ApiError ? err.message : 'Failed to add member.');
    } finally {
      setIsAddingMember(false);
    }
  }

  async function handleRoleChange(memberUserId: number, newRole: ProjectRole) {
    if (!canManageProject) return;
    setMembersError(null);
    setBusyUserId(memberUserId);
    try {
      const updated = await updateProjectMemberRoleApi(project.id, memberUserId, {
        role: newRole,
      });
      setMembers((prev) =>
        prev.map((m) => (m.userId === memberUserId ? updated : m)),
      );
      onShowToast(`Updated ${updated.fullName} to ${updated.role}.`);
    } catch (err) {
      setMembersError(err instanceof ApiError ? err.message : 'Failed to update member role.');
    } finally {
      setBusyUserId(null);
    }
  }

  async function handleRemoveMember(member: ProjectMemberDto) {
    if (!canManageProject) return;
    setMembersError(null);
    setBusyUserId(member.userId);
    try {
      await removeProjectMemberApi(project.id, member.userId);
      onShowToast(`Removed ${member.fullName} from ${project.code}.`);
      await loadMembersData();
    } catch (err) {
      setMembersError(err instanceof ApiError ? err.message : 'Failed to remove member.');
    } finally {
      setBusyUserId(null);
    }
  }

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    if (!canManageProject) return;
    const trimmedName = name.trim();
    const trimmedCode = code.trim().toUpperCase();
    if (!trimmedName) {
      setSettingsError('Project name is required.');
      return;
    }

    setSettingsError(null);
    setIsSavingSettings(true);
    try {
      const updated = await updateProjectApi(project.id, {
        code: trimmedCode || null,
        name: trimmedName,
        description: description.trim() || null,
        isArchived,
      });
      onProjectUpdated(updated);
      onShowToast(`Saved settings for ${updated.code}.`);
    } catch (err) {
      setSettingsError(err instanceof ApiError ? err.message : 'Failed to update project.');
    } finally {
      setIsSavingSettings(false);
    }
  }

  async function handleDeleteProject() {
    if (!canManageProject) return;
    setSettingsError(null);
    setIsDeletingProject(true);
    try {
      await deleteProjectApi(project.id);
      onShowToast(`Moved project ${project.code} to Trash.`);
      onProjectDeleted();
    } catch (err) {
      setSettingsError(err instanceof ApiError ? err.message : 'Failed to delete project.');
      setIsDeletingProject(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-olive-950/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-members-modal-title"
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-sand-300 bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-sand-200 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <span className="rounded bg-sage-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-sage-700 ring-1 ring-sage-200">
              {project.code}
            </span>
            <h2 id="project-members-modal-title" className="text-sm font-semibold text-sand-900">
              {project.name} Ã¢â‚¬â€ Team & Settings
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

        {/* Sub-tabs */}
        <div className="flex items-center gap-1 border-b border-sand-300 bg-sand-150/60 px-5 pt-2">
          <button
            type="button"
            onClick={() => setActiveModalTab('members')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium transition-colors ${
              activeModalTab === 'members'
                ? 'border-sage-600 text-sage-700'
                : 'border-transparent text-sand-700 hover:text-sand-900'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Members ({members.length})</span>
          </button>
          {canManageProject && (
            <button
              type="button"
              onClick={() => setActiveModalTab('settings')}
              className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium transition-colors ${
                activeModalTab === 'settings'
                  ? 'border-sage-600 text-sage-700'
                  : 'border-transparent text-sand-700 hover:text-sand-900'
              }`}
            >
              <Settings className="h-3.5 w-3.5" />
              <span>Project Settings</span>
            </button>
          )}
        </div>

        {/* Body */}
        <div className="tcm-scroll flex-1 overflow-y-auto p-5 text-xs">
          {activeModalTab === 'members' ? (
            <div className="space-y-4">
              {!canManageProject && (
                <div className="flex items-center gap-2 rounded-lg border border-sand-300 bg-sand-150 px-3.5 py-2.5 text-sand-700">
                  <Shield className="h-4 w-4 shrink-0 text-sand-600" />
                  <span>
                    Read-only view. Only <strong>Project Admins</strong> can assign or modify
                    project members and roles.
                  </span>
                </div>
              )}

              {membersError && (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-red-700"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{membersError}</span>
                </div>
              )}

              {canManageProject && (
                <form
                  onSubmit={handleAddMember}
                  className="rounded-xl border border-sand-300 bg-sand-150/70 p-3.5"
                >
                  <div className="mb-2 flex items-center gap-1.5 font-semibold text-sand-900">
                    <UserPlus className="h-3.5 w-3.5 text-sage-600" />
                    <span>Assign User to Project</span>
                  </div>
                  {availableUsers.length === 0 && !isLoadingMembers ? (
                    <p className="text-[11px] text-sand-700">
                      All active users are already assigned to this project.
                    </p>
                  ) : (
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <select
                        aria-label="Select user to add"
                        value={selectedUserId}
                        onChange={(e) => setSelectedUserId(e.target.value)}
                        className="flex-1 rounded-lg border border-sand-300 bg-white px-2.5 py-1.5 text-sand-900 outline-none focus:border-sage-500 focus:ring-2 focus:ring-sage-100"
                      >
                        {availableUsers.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.fullName} ({u.username}{u.email ? ' (' + u.email + ')' : ''})
                          </option>
                        ))}
                      </select>
                      <select
                        aria-label="Select project role"
                        value={selectedRole}
                        onChange={(e) => setSelectedRole(e.target.value as ProjectRole)}
                        className="rounded-lg border border-sand-300 bg-white px-2.5 py-1.5 text-sand-900 outline-none focus:border-sage-500 focus:ring-2 focus:ring-sage-100"
                      >
                        {PROJECT_ROLES.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                      <button
                        type="submit"
                        disabled={isAddingMember || !selectedUserId}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-sage-600 px-3.5 py-1.5 font-medium text-white hover:bg-sage-700 disabled:opacity-50"
                      >
                        {isAddingMember && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        <span>Add Member</span>
                      </button>
                    </div>
                  )}
                </form>
              )}

              {isLoadingMembers ? (
                <div className="flex items-center justify-center py-10 text-sand-700">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin text-sage-600" />
                  <span>Loading team members...</span>
                </div>
              ) : members.length === 0 ? (
                <div className="rounded-xl border border-dashed border-sand-300 py-10 text-center text-sand-700">
                  No project-specific members assigned yet. System Admins still have automatic
                  Admin access.
                </div>
              ) : (
                <div className="divide-y divide-sand-200 rounded-xl border border-sand-300">
                  {members.map((m) => {
                    const isSelf = m.userId === currentUser?.id;
                    const isBusy = busyUserId === m.userId;
                    const disableSelfChange = isSelf && !isSystemAdmin;

                    return (
                      <div
                        key={m.userId}
                        className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-medium text-sand-900">{m.fullName}</span>
                            {isSelf && (
                              <span className="rounded bg-sage-50 px-1.5 py-0.5 text-[10px] font-medium text-sage-700">
                                You
                              </span>
                            )}
                            {m.systemRole === 'Admin' && (
                              <span className="rounded bg-sand-200 px-1.5 py-0.5 text-[10px] font-medium text-sand-700">
                                System Admin
                              </span>
                            )}
                            {!m.isActive && (
                              <span className="rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-medium text-red-700">
                                Inactive
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-sand-700">{m.username}{m.email ? ' (' + m.email + ')' : ''}</p>
                        </div>

                        <div className="flex items-center gap-2">
                          {canManageProject ? (
                            <>
                              <select
                                aria-label={`Role for ${m.fullName}`}
                                value={m.role}
                                disabled={isBusy || disableSelfChange}
                                onChange={(e) =>
                                  void handleRoleChange(m.userId, e.target.value as ProjectRole)
                                }
                                title={
                                  disableSelfChange
                                    ? 'You cannot change your own project admin role'
                                    : undefined
                                }
                                className="rounded-md border border-sand-300 bg-white px-2.5 py-1 text-xs text-sand-900 outline-none focus:border-sage-500 disabled:opacity-60"
                              >
                                {PROJECT_ROLES.map((r) => (
                                  <option key={r} value={r}>
                                    {r}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                disabled={isBusy || disableSelfChange}
                                onClick={() => void handleRemoveMember(m)}
                                title={
                                  disableSelfChange
                                    ? 'You cannot remove yourself'
                                    : `Remove ${m.fullName}`
                                }
                                className="rounded-md border border-sand-300 p-1.5 text-sand-600 hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                {isBusy ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="h-3.5 w-3.5" />
                                )}
                              </button>
                            </>
                          ) : (
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${PROJECT_ROLE_BADGE_CLASSES[m.role]}`}
                            >
                              {m.role}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-5">
              {settingsError && (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-red-700"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{settingsError}</span>
                </div>
              )}

              <form onSubmit={handleSaveSettings} className="space-y-3.5">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="edit-project-code"
                      className="mb-1 block font-medium text-sand-800"
                    >
                      Project Code
                    </label>
                    <input
                      id="edit-project-code"
                      type="text"
                      maxLength={10}
                      value={code}
                      onChange={(e) => setCode(e.target.value.toUpperCase())}
                      className="w-full rounded-lg border border-sand-300 px-3 py-2 font-mono uppercase outline-none focus:border-sage-500 focus:ring-2 focus:ring-sage-100"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="edit-project-name"
                      className="mb-1 block font-medium text-sand-800"
                    >
                      Project Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="edit-project-name"
                      type="text"
                      required
                      maxLength={200}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full rounded-lg border border-sand-300 px-3 py-2 outline-none focus:border-sage-500 focus:ring-2 focus:ring-sage-100"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="edit-project-desc"
                    className="mb-1 block font-medium text-sand-800"
                  >
                    Description
                  </label>
                  <textarea
                    id="edit-project-desc"
                    rows={3}
                    maxLength={1000}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full rounded-lg border border-sand-300 px-3 py-2 outline-none focus:border-sage-500 focus:ring-2 focus:ring-sage-100"
                  />
                </div>

                <label className="flex cursor-pointer items-center gap-2 text-sand-800">
                  <input
                    type="checkbox"
                    checked={isArchived}
                    onChange={(e) => setIsArchived(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-sand-350 text-sage-600 focus:ring-sage-500"
                  />
                  <span>Archive project (hide from active project list by default)</span>
                </label>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={isSavingSettings}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-sage-600 px-3.5 py-1.5 font-medium text-white hover:bg-sage-700 disabled:opacity-50"
                  >
                    {isSavingSettings && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>Save Project Settings</span>
                  </button>
                </div>
              </form>

              <div className="rounded-xl border border-red-200 bg-red-50/50 p-4">
                <h3 className="font-semibold text-red-900">Danger Zone</h3>
                <p className="mt-1 text-[11px] text-red-700">
                  Soft-deleting this project moves it to System Admin Trash. A System Admin can
                  restore it later.
                </p>
                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-1.5 font-medium text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Move Project to Trash</span>
                  </button>
                ) : (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isDeletingProject}
                      onClick={() => void handleDeleteProject()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 font-medium text-white hover:bg-red-700 disabled:opacity-50"
                    >
                      {isDeletingProject && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      <span>Confirm Move to Trash</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="rounded-lg border border-sand-300 bg-white px-3 py-1.5 font-medium text-sand-800 hover:bg-sand-150"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}



