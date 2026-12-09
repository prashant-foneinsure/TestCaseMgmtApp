import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  Bug,
  Check,
  ChevronRight,
  Copy,
  GitBranch,
  History,
  Link2,
  Loader2,
  MessageSquare,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from 'react';
import { ApiError } from '../../api/client';
import {
  createWorkItemApi,
  getWorkItemByIdApi,
  updateWorkItemApi,
} from '../../api/workItems';
import { useAuth } from '../../context/AuthContext';
import type {
  ProjectMemberDto,
  WorkItemDetailDto,
  WorkItemPriority,
  WorkItemStatus,
  WorkItemSummaryDto,
  WorkItemType,
} from '../../types/api';
import {
  formatWorkItemDateTime,
  WORK_ITEM_PRIORITY_META,
  WORK_ITEM_PRIORITY_OPTIONS,
  WORK_ITEM_STATUS_META,
  WORK_ITEM_STATUS_OPTIONS,
  WORK_ITEM_TYPE_META,
  WORK_ITEM_TYPE_OPTIONS,
} from '../../utils/workItemBadges';
import { getWorkItemPermalink } from '../../utils/workspaceNavigation';
import {
  ScreenshotLightboxModal,
  type LightboxAttachment,
} from '../test-runs/ScreenshotLightboxModal';
import { TestCaseLinkPickerModal } from './TestCaseLinkPickerModal';
import { WorkItemCommentsTab } from './WorkItemCommentsTab';
import { WorkItemHistoryTab } from './WorkItemHistoryTab';
import { WorkItemLinkedFailuresTab } from './WorkItemLinkedFailuresTab';
import { WorkItemLinkedTestsTab } from './WorkItemLinkedTestsTab';

export type WorkItemDrawerMode =
  | { kind: 'create'; defaultParentId: number | null; defaultType?: WorkItemType }
  | { kind: 'edit'; workItemId: number };

interface WorkItemDrawerProps {
  projectId: number;
  mode: WorkItemDrawerMode;
  members: ProjectMemberDto[];
  parentCandidates: WorkItemSummaryDto[];
  canEditWorkItems: boolean;
  canDeleteWorkItems: boolean;
  isModalOpenAbove: boolean;
  onClose: () => void;
  onOpenWorkItem: (workItemId: number) => void;
  onCreateChild: (parentId: number) => void;
  onCreated: (created: WorkItemDetailDto) => void;
  onUpdated: (updated: WorkItemDetailDto) => void;
  onCommentCountChanged: (workItemId: number, nextCount: number) => void;
  onLinkedTestCasesChanged?: (workItemId: number, nextCount: number) => void;
  externalRefreshNonce?: number;
  onRequestDelete: (workItem: { id: number; workItemKey: string; title: string }) => void;
  onShowToast: (message: string, tone?: 'success' | 'warning' | 'error') => void;
}

type DrawerTab = 'details' | 'failures' | 'tests' | 'comments' | 'history';

/**
 * Right slide-over drawer for creating, inspecting, and editing work items with comments and history.
 */
export function WorkItemDrawer({
  projectId,
  mode,
  members,
  parentCandidates,
  canEditWorkItems,
  canDeleteWorkItems,
  isModalOpenAbove,
  onClose,
  onOpenWorkItem,
  onCreateChild,
  onCreated,
  onUpdated,
  onCommentCountChanged,
  onLinkedTestCasesChanged,
  externalRefreshNonce = 0,
  onRequestDelete,
  onShowToast,
}: WorkItemDrawerProps) {
  const { user: currentUser } = useAuth();

  const [activeTab, setActiveTab] = useState<DrawerTab>('details');
  const [detail, setDetail] = useState<WorkItemDetailDto | null>(null);
  const [commentCount, setCommentCount] = useState(0);
  const [linkedTestCount, setLinkedTestCount] = useState(0);
  const [linkedTestsRefreshNonce, setLinkedTestsRefreshNonce] = useState(0);
  const [historyRefreshNonce, setHistoryRefreshNonce] = useState(0);
  const [linkPickerLinkedIds, setLinkPickerLinkedIds] = useState<Set<number> | null>(null);
  const [lightboxAttachment, setLightboxAttachment] = useState<LightboxAttachment | null>(null);
  const [isLoading, setIsLoading] = useState(mode.kind === 'edit');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Form state
  const [type, setType] = useState<WorkItemType>(
    mode.kind === 'create' ? (mode.defaultType ?? 'Task') : 'Task',
  );
  const [title, setTitle] = useState('');
  const [status, setStatus] = useState<WorkItemStatus>('Backlog');
  const [priority, setPriority] = useState<WorkItemPriority>('Medium');
  const [assigneeUserId, setAssigneeUserId] = useState<number | null>(null);
  const [parentId, setParentId] = useState<number | null>(
    mode.kind === 'create' ? mode.defaultParentId : null,
  );
  const [description, setDescription] = useState('');
  const [acceptanceCriteria, setAcceptanceCriteria] = useState('');
  const [rowVersion, setRowVersion] = useState('');

  const [formError, setFormError] = useState<string | null>(null);
  const [conflictMessage, setConflictMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isReloadingLatest, setIsReloadingLatest] = useState(false);

  const applyDetailToForm = useCallback((dto: WorkItemDetailDto) => {
    setDetail(dto);
    setCommentCount(dto.commentCount);
    setLinkedTestCount(dto.linkedTestCaseCount);
    setType(dto.type);
    setTitle(dto.title);
    setStatus(dto.status);
    setPriority(dto.priority);
    setAssigneeUserId(dto.assigneeUserId);
    setParentId(dto.parentId);
    setDescription(dto.description ?? '');
    setAcceptanceCriteria(dto.acceptanceCriteria ?? '');
    setRowVersion(dto.rowVersion);
    setFormError(null);
    setConflictMessage(null);
  }, []);

  useEffect(() => {
    setActiveTab('details');
    setFormError(null);
    setConflictMessage(null);
    setCopiedLink(false);
    setLinkPickerLinkedIds(null);
    setLightboxAttachment(null);

    if (mode.kind === 'create') {
      setDetail(null);
      setCommentCount(0);
      setLinkedTestCount(0);
      setIsLoading(false);
      setLoadError(null);
      setType(mode.defaultType ?? 'Task');
      setTitle('');
      setStatus('Backlog');
      setPriority('Medium');
      setAssigneeUserId(null);
      setParentId(mode.defaultParentId);
      setDescription('');
      setAcceptanceCriteria('');
      setRowVersion('');
      return;
    }

    const controller = new AbortController();
    setIsLoading(true);
    setLoadError(null);

    getWorkItemByIdApi(mode.workItemId, controller.signal)
      .then((dto) => {
        if (controller.signal.aborted) return;
        if (dto.projectId !== projectId) {
          setDetail(null);
          setLoadError('This work item belongs to a different project.');
          return;
        }
        applyDetailToForm(dto);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError) {
          setLoadError(err.message);
        } else {
          setLoadError('Unable to load work item details.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => controller.abort();
  }, [mode, projectId, applyDetailToForm]);

  useEffect(() => {
    if (externalRefreshNonce > 0 && mode.kind === 'edit') {
      setLinkedTestsRefreshNonce((n) => n + 1);
      setHistoryRefreshNonce((n) => n + 1);
    }
  }, [externalRefreshNonce, mode.kind]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (
        e.key === 'Escape' &&
        !isModalOpenAbove &&
        !linkPickerLinkedIds &&
        !lightboxAttachment
      ) {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isModalOpenAbove, linkPickerLinkedIds, lightboxAttachment, onClose]);

  const assigneeOptions = useMemo(() => {
    const activeMembers = members.filter((m) => m.isActive);
    const seen = new Set(activeMembers.map((m) => m.userId));
    const options = activeMembers.map((m) => ({
      userId: m.userId,
      label: `${m.fullName} (${m.role})${m.userId === currentUser?.id ? ' — You' : ''}`,
    }));

    if (
      currentUser &&
      currentUser.systemRole === 'Admin' &&
      !seen.has(currentUser.id)
    ) {
      seen.add(currentUser.id);
      options.push({
        userId: currentUser.id,
        label: `${currentUser.fullName} (System Admin — You)`,
      });
    }

    if (assigneeUserId !== null && !seen.has(assigneeUserId)) {
      options.push({
        userId: assigneeUserId,
        label: detail?.assigneeName
          ? `${detail.assigneeName} (Current)`
          : `User #${assigneeUserId}`,
      });
    }

    return options;
  }, [members, currentUser, assigneeUserId, detail?.assigneeName]);

  const parentOptions = useMemo(() => {
    const currentId = mode.kind === 'edit' ? mode.workItemId : null;
    const filtered = parentCandidates.filter((item) => item.id !== currentId);
    const seen = new Set(filtered.map((item) => item.id));

    const options = filtered.map((item) => ({
      id: item.id,
      workItemKey: item.workItemKey,
      title: item.title,
      type: item.type,
    }));

    if (detail?.parent && !seen.has(detail.parent.id) && detail.parent.id !== currentId) {
      options.unshift({
        id: detail.parent.id,
        workItemKey: detail.parent.workItemKey,
        title: detail.parent.title,
        type: detail.parent.type,
      });
    }

    return options;
  }, [parentCandidates, mode, detail?.parent]);

  const createParentSummary = useMemo(() => {
    if (mode.kind !== 'create' || mode.defaultParentId === null) {
      return null;
    }
    return parentCandidates.find((item) => item.id === mode.defaultParentId) ?? null;
  }, [mode, parentCandidates]);

  const handleCommentCountChange = useCallback(
    (nextCount: number) => {
      setCommentCount(nextCount);
      if (mode.kind === 'edit') {
        onCommentCountChanged(mode.workItemId, nextCount);
      }
    },
    [mode, onCommentCountChanged],
  );

  const handleLinksSyncedFromTab = useCallback((count: number) => {
    setLinkedTestCount(count);
  }, []);

  const handleLinksMutatedFromTab = useCallback(
    (nextCount: number) => {
      setLinkedTestCount(nextCount);
      setHistoryRefreshNonce((n) => n + 1);
      if (mode.kind === 'edit') {
        onLinkedTestCasesChanged?.(mode.workItemId, nextCount);
      }
    },
    [mode, onLinkedTestCasesChanged],
  );

  async function handleCopyLink() {
    if (mode.kind !== 'edit') return;
    const permalink = getWorkItemPermalink(projectId, mode.workItemId);
    try {
      await navigator.clipboard.writeText(permalink);
      setCopiedLink(true);
      onShowToast(`Copied link to ${detail?.workItemKey ?? `#${mode.workItemId}`}.`);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      onShowToast('Unable to copy link to clipboard.', 'warning');
    }
  }

  async function handleReloadLatest() {
    if (mode.kind !== 'edit') return;
    setIsReloadingLatest(true);
    setFormError(null);
    try {
      const latest = await getWorkItemByIdApi(mode.workItemId);
      applyDetailToForm(latest);
      onUpdated(latest);
      onShowToast(`Reloaded latest ${latest.workItemKey}.`);
    } catch (err) {
      setFormError(
        err instanceof ApiError ? err.message : 'Failed to reload latest work item version.',
      );
    } finally {
      setIsReloadingLatest(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!canEditWorkItems) return;

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setFormError('Work item title is required.');
      return;
    }

    const normalizedDescription = description.trim().length > 0 ? description.trim() : null;
    const normalizedAcceptanceCriteria =
      acceptanceCriteria.trim().length > 0 ? acceptanceCriteria.trim() : null;

    setFormError(null);
    setIsSaving(true);

    try {
      if (mode.kind === 'create') {
        const created = await createWorkItemApi(projectId, {
          type,
          title: trimmedTitle,
          parentId,
          description: normalizedDescription,
          acceptanceCriteria: normalizedAcceptanceCriteria,
          status,
          priority,
          assigneeUserId,
        });
        onCreated(created);
      } else {
        const updated = await updateWorkItemApi(mode.workItemId, {
          type,
          parentId,
          title: trimmedTitle,
          description: normalizedDescription,
          acceptanceCriteria: normalizedAcceptanceCriteria,
          status,
          priority,
          assigneeUserId,
          rowVersion,
        });
        applyDetailToForm(updated);
        onUpdated(updated);
        onShowToast(`Saved ${updated.workItemKey}.`);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setConflictMessage(
          err.message ||
            'This work item was modified by another user. Reload the latest version before saving.',
        );
      } else if (err instanceof ApiError) {
        setFormError(err.message);
      } else {
        setFormError('Failed to save work item. Please try again.');
      }
    } finally {
      setIsSaving(false);
    }
  }

  const isSpecType = type === 'Requirement' || type === 'Story';
  const typeMeta = WORK_ITEM_TYPE_META[detail?.type ?? type];
  const TypeIcon = typeMeta.icon;

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-slate-900/30 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={mode.kind === 'create' ? 'New Work Item' : 'Work Item Inspector'}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="flex h-full w-full max-w-2xl flex-col border-l border-slate-200 bg-white shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {mode.kind === 'create' ? (
              <>
                <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700 ring-1 ring-indigo-200">
                  New Work Item
                </span>
                {createParentSummary && (
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-600">
                    Child of {createParentSummary.workItemKey}
                  </span>
                )}
              </>
            ) : (
              <>
                <span
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium ${typeMeta.badgeClass}`}
                >
                  <TypeIcon className={`h-3 w-3 ${typeMeta.iconClass}`} />
                  <span>{typeMeta.label}</span>
                </span>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-800">
                  {detail?.workItemKey ?? `#${mode.workItemId}`}
                </span>
              </>
            )}

            {!canEditWorkItems && (
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">
                Read-only
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {mode.kind === 'edit' && (
              <button
                type="button"
                onClick={() => void handleCopyLink()}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                title="Copy permalink to work item"
              >
                {copiedLink ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    <span className="text-emerald-700">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 text-slate-500" />
                    <span>Copy link</span>
                  </>
                )}
              </button>
            )}

            {mode.kind === 'edit' && detail && canDeleteWorkItems && (
              <button
                type="button"
                onClick={() =>
                  onRequestDelete({
                    id: detail.id,
                    workItemKey: detail.workItemKey,
                    title: detail.title,
                  })
                }
                className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
                title="Delete work item"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="Close drawer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Drawer Tabs (Edit Mode) */}
        {mode.kind === 'edit' && !isLoading && !loadError && (
          <div className="flex items-center gap-1 border-b border-slate-200 bg-slate-50/70 px-5">
            <button
              type="button"
              onClick={() => setActiveTab('details')}
              className={`border-b-2 px-3 py-2 text-xs font-medium transition-colors ${
                activeTab === 'details'
                  ? 'border-indigo-600 text-indigo-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              Details
            </button>

            {detail && detail.linkedRunItems.length > 0 && (
              <button
                type="button"
                onClick={() => setActiveTab('failures')}
                className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium transition-colors ${
                  activeTab === 'failures'
                    ? 'border-indigo-600 text-indigo-700'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Bug className="h-3.5 w-3.5 text-rose-500" />
                <span>Failures</span>
                <span className="rounded-full bg-rose-100 px-1.5 py-0.2 text-[10px] font-semibold text-rose-700">
                  {detail.linkedRunItems.length}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setActiveTab('tests')}
              className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium transition-colors ${
                activeTab === 'tests'
                  ? 'border-indigo-600 text-indigo-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Link2 className="h-3.5 w-3.5" />
              <span>Linked Tests</span>
              <span className="rounded-full bg-slate-200/80 px-1.5 py-0.2 text-[10px] font-semibold text-slate-600">
                {linkedTestCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('comments')}
              className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium transition-colors ${
                activeTab === 'comments'
                  ? 'border-indigo-600 text-indigo-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span>Comments</span>
              <span className="rounded-full bg-slate-200/80 px-1.5 py-0.2 text-[10px] font-semibold text-slate-600">
                {commentCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium transition-colors ${
                activeTab === 'history'
                  ? 'border-indigo-600 text-indigo-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <History className="h-3.5 w-3.5" />
              <span>History</span>
            </button>
          </div>
        )}

        {/* Drawer Body */}
        {isLoading ? (
          <div className="flex flex-1 items-center justify-center text-xs text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-indigo-600" />
            <span>Loading work item...</span>
          </div>
        ) : loadError ? (
          <div className="flex flex-1 items-center justify-center p-6">
            <div className="max-w-sm space-y-3 rounded-xl border border-red-200 bg-red-50 p-5 text-center text-xs text-red-700">
              <AlertCircle className="mx-auto h-5 w-5" />
              <p>{loadError}</p>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-red-200 bg-white px-3.5 py-1.5 font-medium text-red-700 hover:bg-red-100"
              >
                Back to Issues
              </button>
            </div>
          </div>
        ) : activeTab === 'failures' && mode.kind === 'edit' && detail ? (
          <WorkItemLinkedFailuresTab
            projectId={projectId}
            linkedRunItems={detail.linkedRunItems}
            onPreviewAttachment={(att) => setLightboxAttachment(att)}
          />
        ) : activeTab === 'tests' && mode.kind === 'edit' && detail ? (
          <WorkItemLinkedTestsTab
            workItemId={mode.workItemId}
            workItemKey={detail.workItemKey}
            workItemType={detail.type}
            canManageLinks={canEditWorkItems}
            refreshNonce={linkedTestsRefreshNonce}
            onRequestOpenLinkModal={(alreadyLinkedIds) =>
              setLinkPickerLinkedIds(alreadyLinkedIds)
            }
            onLinksSynced={handleLinksSyncedFromTab}
            onLinksMutated={handleLinksMutatedFromTab}
            onShowToast={onShowToast}
          />
        ) : activeTab === 'comments' && mode.kind === 'edit' ? (
          <WorkItemCommentsTab
            workItemId={mode.workItemId}
            canEditWorkItems={canEditWorkItems}
            canDeleteWorkItems={canDeleteWorkItems}
            onCommentCountChange={handleCommentCountChange}
          />
        ) : activeTab === 'history' && mode.kind === 'edit' ? (
          <WorkItemHistoryTab
            workItemId={mode.workItemId}
            refreshKey={`${detail?.rowVersion ?? ''}-${historyRefreshNonce}`}
          />
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
            <div className="tcm-scroll flex-1 space-y-4 overflow-y-auto p-5">
              {/* Concurrency Conflict Banner */}
              {conflictMessage && (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900"
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <div>
                      <div className="font-semibold">Concurrency conflict detected (409)</div>
                      <p className="mt-0.5 text-amber-800">{conflictMessage}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleReloadLatest()}
                    disabled={isReloadingLatest}
                    className="inline-flex items-center gap-1.5 rounded-md bg-amber-600 px-3 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-amber-700 disabled:opacity-60"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${isReloadingLatest ? 'animate-spin' : ''}`}
                    />
                    <span>{isReloadingLatest ? 'Reloading...' : 'Reload Latest'}</span>
                  </button>
                </div>
              )}

              {formError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Title */}
              <div>
                <label
                  htmlFor="wi-title"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Title <span className="text-red-500">*</span>
                </label>
                <input
                  id="wi-title"
                  type="text"
                  required
                  maxLength={300}
                  disabled={!canEditWorkItems}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Enter a concise summary of the work item"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50 disabled:text-slate-600"
                />
              </div>

              {/* Facet Selectors */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="wi-type"
                    className="mb-1 block text-xs font-medium text-slate-700"
                  >
                    Type
                  </label>
                  <select
                    id="wi-type"
                    disabled={!canEditWorkItems}
                    value={type}
                    onChange={(e) => setType(e.target.value as WorkItemType)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50 disabled:text-slate-600"
                  >
                    {WORK_ITEM_TYPE_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {WORK_ITEM_TYPE_META[opt].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="wi-status"
                    className="mb-1 block text-xs font-medium text-slate-700"
                  >
                    Status
                  </label>
                  <select
                    id="wi-status"
                    disabled={!canEditWorkItems}
                    value={status}
                    onChange={(e) => setStatus(e.target.value as WorkItemStatus)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50 disabled:text-slate-600"
                  >
                    {WORK_ITEM_STATUS_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {WORK_ITEM_STATUS_META[opt].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="wi-priority"
                    className="mb-1 block text-xs font-medium text-slate-700"
                  >
                    Priority
                  </label>
                  <select
                    id="wi-priority"
                    disabled={!canEditWorkItems}
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as WorkItemPriority)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50 disabled:text-slate-600"
                  >
                    {WORK_ITEM_PRIORITY_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {WORK_ITEM_PRIORITY_META[opt].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="wi-assignee"
                    className="mb-1 block text-xs font-medium text-slate-700"
                  >
                    Assignee
                  </label>
                  <select
                    id="wi-assignee"
                    disabled={!canEditWorkItems}
                    value={assigneeUserId === null ? '' : String(assigneeUserId)}
                    onChange={(e) =>
                      setAssigneeUserId(e.target.value ? Number(e.target.value) : null)
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50 disabled:text-slate-600"
                  >
                    <option value="">Unassigned</option>
                    {assigneeOptions.map((opt) => (
                      <option key={opt.userId} value={opt.userId}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Parent Work Item Selector */}
              <div>
                <label
                  htmlFor="wi-parent"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Parent Work Item
                </label>
                <select
                  id="wi-parent"
                  disabled={!canEditWorkItems}
                  value={parentId === null ? '' : String(parentId)}
                  onChange={(e) => setParentId(e.target.value ? Number(e.target.value) : null)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50 disabled:text-slate-600"
                >
                  <option value="">No Parent (Top-Level)</option>
                  {parentOptions.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {`${opt.workItemKey} — ${opt.title} (${opt.type})`}
                    </option>
                  ))}
                </select>
              </div>

              {/* Description */}
              <div>
                <label
                  htmlFor="wi-description"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Description
                </label>
                <textarea
                  id="wi-description"
                  rows={4}
                  maxLength={20000}
                  disabled={!canEditWorkItems}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Context, reproduction steps, or implementation notes..."
                  className="w-full resize-y rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50 disabled:text-slate-600"
                />
              </div>

              {/* Acceptance Criteria (always editable; visually highlighted for Requirement / Story) */}
              <div
                className={`rounded-xl border p-3.5 transition-colors ${
                  isSpecType
                    ? 'border-indigo-200 bg-indigo-50/35'
                    : 'border-slate-200 bg-slate-50/50'
                }`}
              >
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="wi-acceptance-criteria"
                    className={`flex items-center gap-1.5 text-xs font-semibold ${
                      isSpecType ? 'text-indigo-900' : 'text-slate-700'
                    }`}
                  >
                    {isSpecType && <Sparkles className="h-3.5 w-3.5 text-indigo-600" />}
                    <span>Acceptance Criteria</span>
                  </label>
                  {isSpecType && (
                    <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                      Key {type} Specification
                    </span>
                  )}
                </div>
                <textarea
                  id="wi-acceptance-criteria"
                  rows={4}
                  maxLength={20000}
                  disabled={!canEditWorkItems}
                  value={acceptanceCriteria}
                  onChange={(e) => setAcceptanceCriteria(e.target.value)}
                  placeholder={
                    isSpecType
                      ? `Define clear, testable acceptance conditions for this ${type.toLowerCase()}...`
                      : 'Optional acceptance criteria or definition of done...'
                  }
                  className="w-full resize-y rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50 disabled:text-slate-600"
                />
              </div>

              {/* Hierarchy Navigation (Parent Link + Child Items) */}
              {mode.kind === 'edit' && detail && (
                <div className="space-y-3 border-t border-slate-200 pt-4">
                  {detail.parent && (
                    <div>
                      <div className="mb-1.5 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                        Parent Work Item
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenWorkItem(detail.parent!.id)}
                        className="group flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-xs transition-colors hover:border-indigo-300 hover:bg-indigo-50/40"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                            {detail.parent.workItemKey}
                          </span>
                          <span className="truncate font-medium text-slate-800 group-hover:text-indigo-700">
                            {detail.parent.title}
                          </span>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                              WORK_ITEM_STATUS_META[detail.parent.status].badgeClass
                            }`}
                          >
                            {WORK_ITEM_STATUS_META[detail.parent.status].label}
                          </span>
                          <ArrowUpRight className="h-3.5 w-3.5 text-slate-400 group-hover:text-indigo-600" />
                        </div>
                      </button>
                    </div>
                  )}

                  <div>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                        <GitBranch className="h-3.5 w-3.5 text-slate-400" />
                        <span>Child Items ({detail.children.length})</span>
                      </div>

                      {canEditWorkItems && (
                        <button
                          type="button"
                          onClick={() => onCreateChild(detail.id)}
                          className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-medium text-indigo-700 hover:bg-indigo-100"
                        >
                          <Plus className="h-3 w-3" />
                          <span>Add Child</span>
                        </button>
                      )}
                    </div>

                    {detail.children.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-3 py-3 text-center text-[11px] text-slate-500">
                        No child work items linked to {detail.workItemKey}.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
                        {detail.children.map((child) => {
                          const childTypeMeta = WORK_ITEM_TYPE_META[child.type];
                          const ChildTypeIcon = childTypeMeta.icon;
                          const childStatusMeta = WORK_ITEM_STATUS_META[child.status];

                          return (
                            <button
                              key={child.id}
                              type="button"
                              onClick={() => onOpenWorkItem(child.id)}
                              className="group flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors hover:bg-slate-50"
                            >
                              <div className="flex min-w-0 items-center gap-2">
                                <ChildTypeIcon
                                  className={`h-3.5 w-3.5 shrink-0 ${childTypeMeta.iconClass}`}
                                />
                                <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                                  {child.workItemKey}
                                </span>
                                <span className="truncate font-medium text-slate-800 group-hover:text-indigo-700">
                                  {child.title}
                                </span>
                              </div>
                              <div className="flex shrink-0 items-center gap-2">
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${childStatusMeta.badgeClass}`}
                                >
                                  {childStatusMeta.label}
                                </span>
                                <ChevronRight className="h-3.5 w-3.5 text-slate-400 group-hover:text-indigo-600" />
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Audit Metadata */}
                  <div className="rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
                    <div>
                      Created by <strong className="text-slate-700">{detail.createdByName}</strong>{' '}
                      on {formatWorkItemDateTime(detail.createdAt)}
                    </div>
                    <div className="mt-0.5">
                      Last updated by{' '}
                      <strong className="text-slate-700">{detail.updatedByName}</strong> on{' '}
                      {formatWorkItemDateTime(detail.updatedAt)}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Footer Actions */}
            <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50/70 px-5 py-3">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {canEditWorkItems ? 'Cancel' : 'Close'}
              </button>
              {canEditWorkItems && (
                <button
                  type="submit"
                  disabled={isSaving || !title.trim()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isSaving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {isSaving
                      ? 'Saving...'
                      : mode.kind === 'create'
                        ? 'Create Work Item'
                        : 'Save Changes'}
                  </span>
                </button>
              )}
            </div>
          </form>
        )}
      </div>

      {linkPickerLinkedIds && mode.kind === 'edit' && detail && (
        <TestCaseLinkPickerModal
          projectId={projectId}
          workItem={{ id: detail.id, workItemKey: detail.workItemKey, title: detail.title }}
          initialLinkedIds={linkPickerLinkedIds}
          onClose={() => setLinkPickerLinkedIds(null)}
          onLinked={(updated) => {
            setLinkPickerLinkedIds(null);
            setLinkedTestCount(updated.length);
            setLinkedTestsRefreshNonce((n) => n + 1);
            setHistoryRefreshNonce((n) => n + 1);
            onLinkedTestCasesChanged?.(detail.id, updated.length);
            onShowToast(`Linked test cases on ${detail.workItemKey}.`);
          }}
        />
      )}

      {lightboxAttachment && (
        <ScreenshotLightboxModal
          attachment={lightboxAttachment}
          canDelete={false}
          isDeleting={false}
          onClose={() => setLightboxAttachment(null)}
          onDelete={() => {}}
        />
      )}
    </div>
  );
}
