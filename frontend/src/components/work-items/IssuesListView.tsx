import {
  AlertCircle,
  AlertTriangle,
  Bug,
  GitBranch,
  Link2,
  ListTodo,
  Loader2,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  UserCheck,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError } from '../../api/client';
import {
  getWorkItemByIdApi,
  getWorkItemsApi,
  updateWorkItemStatusApi,
} from '../../api/workItems';
import { useAuth } from '../../context/AuthContext';
import type {
  ProjectDto,
  ProjectMemberDto,
  WorkItemDetailDto,
  WorkItemPriority,
  WorkItemStatus,
  WorkItemSummaryDto,
  WorkItemType,
} from '../../types/api';
import {
  getUserInitials,
  WORK_ITEM_PRIORITY_META,
  WORK_ITEM_PRIORITY_OPTIONS,
  WORK_ITEM_STATUS_META,
  WORK_ITEM_STATUS_OPTIONS,
  WORK_ITEM_TYPE_META,
  WORK_ITEM_TYPE_OPTIONS,
} from '../../utils/workItemBadges';
import type { IssuesSubView } from '../../utils/workspaceNavigation';

interface IssuesListViewProps {
  project: ProjectDto;
  issuesView: Exclude<IssuesSubView, 'board'>;
  members: ProjectMemberDto[];
  canEditWorkItems: boolean;
  selectedWorkItemId: number | null;
  refreshNonce: number;
  patchedDetail: WorkItemDetailDto | null;
  commentCountPatch: { workItemId: number; count: number; nonce: number } | null;
  linkedTestCountPatch: { workItemId: number; count: number; nonce: number } | null;
  deletedItemPatch: { workItemId: number; nonce: number } | null;
  onSelectIssuesView: (view: IssuesSubView) => void;
  onOpenWorkItem: (workItemId: number) => void;
  onOpenCreate: (defaultType?: WorkItemType) => void;
  onWorkItemUpdated: (updated: WorkItemDetailDto) => void;
  onShowToast: (message: string, tone?: 'success' | 'warning' | 'error') => void;
}

function summaryFromDetail(
  existing: WorkItemSummaryDto,
  detail: WorkItemDetailDto,
): WorkItemSummaryDto {
  return {
    ...existing,
    type: detail.type,
    title: detail.title,
    status: detail.status,
    priority: detail.priority,
    parentId: detail.parentId,
    parentKey: detail.parent?.workItemKey ?? null,
    parentTitle: detail.parent?.title ?? null,
    assigneeUserId: detail.assigneeUserId,
    assigneeName: detail.assigneeName,
    childCount: detail.children.length,
    commentCount: detail.commentCount,
    linkedTestCaseCount: detail.linkedTestCaseCount,
    rowVersion: detail.rowVersion,
    updatedByUserId: detail.updatedByUserId,
    updatedAt: detail.updatedAt,
  };
}

const VIEW_HEADERS: Record<
  Exclude<IssuesSubView, 'board'>,
  { title: string; subtitle: string; icon: typeof ListTodo }
> = {
  all: {
    title: 'All Issues',
    subtitle: 'Track Epics, Requirements, Stories, Tasks, and Bugs in one unified list.',
    icon: ListTodo,
  },
  bugs: {
    title: 'Bugs',
    subtitle: 'Quick view pre-filtered to defect work items in this project.',
    icon: Bug,
  },
  'my-issues': {
    title: 'My Issues',
    subtitle: 'Quick view showing work items currently assigned to you.',
    icon: UserCheck,
  },
};

/**
 * High-density Issues list/table view with search, quick-views, filters, and inline status updates.
 */
export function IssuesListView({
  project,
  issuesView,
  members,
  canEditWorkItems,
  selectedWorkItemId,
  refreshNonce,
  patchedDetail,
  commentCountPatch,
  linkedTestCountPatch,
  deletedItemPatch,
  onSelectIssuesView,
  onOpenWorkItem,
  onOpenCreate,
  onWorkItemUpdated,
  onShowToast,
}: IssuesListViewProps) {
  const { user: currentUser } = useAuth();

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<WorkItemType | ''>(
    issuesView === 'bugs' ? 'Bug' : '',
  );
  const [statusFilter, setStatusFilter] = useState<WorkItemStatus | ''>('');
  const [priorityFilter, setPriorityFilter] = useState<WorkItemPriority | ''>('');
  const [assigneeFilter, setAssigneeFilter] = useState<string>(
    issuesView === 'my-issues' && currentUser ? String(currentUser.id) : '',
  );

  const [items, setItems] = useState<WorkItemSummaryDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [conflictBanner, setConflictBanner] = useState<string | null>(null);
  const [updatingStatusId, setUpdatingStatusId] = useState<number | null>(null);
  const [manualRefreshNonce, setManualRefreshNonce] = useState(0);

  const hasLoadedOnceRef = useRef(false);
  const skipNextViewSyncRef = useRef(false);
  const prevProjectIdRef = useRef(project.id);
  const prevIssuesViewRef = useRef(issuesView);

  // Debounce search input
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Reset all filters when switching projects
  useEffect(() => {
    if (prevProjectIdRef.current !== project.id) {
      prevProjectIdRef.current = project.id;
      hasLoadedOnceRef.current = false;
      setItems([]);
      setSearchInput('');
      setDebouncedSearch('');
      setStatusFilter('');
      setPriorityFilter('');
      setConflictBanner(null);
      setTypeFilter(issuesView === 'bugs' ? 'Bug' : '');
      setAssigneeFilter(
        issuesView === 'my-issues' && currentUser ? String(currentUser.id) : '',
      );
      prevIssuesViewRef.current = issuesView;
    }
  }, [project.id, issuesView, currentUser]);

  // Sync quick-view presets when left rail navigation changes issuesView
  useEffect(() => {
    if (prevIssuesViewRef.current === issuesView) {
      return;
    }
    prevIssuesViewRef.current = issuesView;

    if (skipNextViewSyncRef.current) {
      skipNextViewSyncRef.current = false;
      return;
    }

    if (issuesView === 'bugs') {
      setTypeFilter('Bug');
      setAssigneeFilter('');
    } else if (issuesView === 'my-issues') {
      setTypeFilter('');
      setAssigneeFilter(currentUser ? String(currentUser.id) : '');
    } else {
      setTypeFilter('');
      setAssigneeFilter('');
    }
  }, [issuesView, currentUser]);

  // Patch item in-place when edited/reloaded in drawer
  useEffect(() => {
    if (!patchedDetail) return;
    setItems((prev) =>
      prev.map((row) =>
        row.id === patchedDetail.id ? summaryFromDetail(row, patchedDetail) : row,
      ),
    );
  }, [patchedDetail]);

  // Patch comment count immediately when comments are added/deleted in drawer
  useEffect(() => {
    if (!commentCountPatch) return;
    setItems((prev) =>
      prev.map((row) =>
        row.id === commentCountPatch.workItemId
          ? { ...row, commentCount: commentCountPatch.count }
          : row,
      ),
    );
  }, [commentCountPatch]);

  // Patch linked test case count immediately when links change in drawer
  useEffect(() => {
    if (!linkedTestCountPatch) return;
    setItems((prev) =>
      prev.map((row) =>
        row.id === linkedTestCountPatch.workItemId
          ? { ...row, linkedTestCaseCount: linkedTestCountPatch.count }
          : row,
      ),
    );
  }, [linkedTestCountPatch]);

  // Remove deleted item immediately from list
  useEffect(() => {
    if (!deletedItemPatch) return;
    setItems((prev) => prev.filter((row) => row.id !== deletedItemPatch.workItemId));
  }, [deletedItemPatch]);

  const fetchWorkItems = useCallback(
    (signal?: AbortSignal) => {
      const isUnassigned = assigneeFilter === 'unassigned';
      const parsedAssignee =
        !isUnassigned && assigneeFilter !== '' ? Number(assigneeFilter) : null;

      return getWorkItemsApi(
        project.id,
        {
          type: typeFilter,
          status: statusFilter,
          priority: priorityFilter,
          unassigned: isUnassigned,
          assigneeUserId:
            parsedAssignee !== null && Number.isFinite(parsedAssignee) ? parsedAssignee : null,
          search: debouncedSearch,
        },
        signal,
      );
    },
    [project.id, typeFilter, statusFilter, priorityFilter, assigneeFilter, debouncedSearch],
  );

  useEffect(() => {
    const controller = new AbortController();
    if (hasLoadedOnceRef.current) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }
    setLoadError(null);

    fetchWorkItems(controller.signal)
      .then((rows) => {
        if (controller.signal.aborted) return;
        setItems(rows);
        hasLoadedOnceRef.current = true;
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setLoadError(err instanceof ApiError ? err.message : 'Unable to load work items.');
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
          setIsRefreshing(false);
        }
      });

    return () => controller.abort();
  }, [fetchWorkItems, refreshNonce, manualRefreshNonce]);

  const assigneeDropdownOptions = useMemo(() => {
    const seen = new Set<number>();
    const list: { userId: number; label: string }[] = [];

    for (const member of members) {
      seen.add(member.userId);
      list.push({
        userId: member.userId,
        label: `${member.fullName}${member.userId === currentUser?.id ? ' (You)' : ''}`,
      });
    }

    if (currentUser && !seen.has(currentUser.id)) {
      list.unshift({
        userId: currentUser.id,
        label: `${currentUser.fullName} (You)`,
      });
    }

    return list;
  }, [members, currentUser]);

  const hasActiveFilters =
    searchInput.trim().length > 0 ||
    typeFilter !== '' ||
    statusFilter !== '' ||
    priorityFilter !== '' ||
    assigneeFilter !== '' ||
    issuesView !== 'all';

  function handleTypeFilterChange(nextType: WorkItemType | '') {
    setTypeFilter(nextType);
    if (issuesView === 'bugs' && nextType !== 'Bug') {
      skipNextViewSyncRef.current = true;
      onSelectIssuesView('all');
    }
  }

  function handleAssigneeFilterChange(nextAssignee: string) {
    setAssigneeFilter(nextAssignee);
    if (
      issuesView === 'my-issues' &&
      (!currentUser || nextAssignee !== String(currentUser.id))
    ) {
      skipNextViewSyncRef.current = true;
      onSelectIssuesView('all');
    }
  }

  function handleClearFilters() {
    setSearchInput('');
    setDebouncedSearch('');
    setTypeFilter('');
    setStatusFilter('');
    setPriorityFilter('');
    setAssigneeFilter('');
    if (issuesView !== 'all') {
      onSelectIssuesView('all');
    }
  }

  async function handleInlineStatusChange(
    item: WorkItemSummaryDto,
    nextStatus: WorkItemStatus,
  ) {
    if (!canEditWorkItems || nextStatus === item.status || updatingStatusId === item.id) {
      return;
    }

    setConflictBanner(null);
    setUpdatingStatusId(item.id);
    try {
      const updated = await updateWorkItemStatusApi(item.id, {
        status: nextStatus,
        rowVersion: item.rowVersion,
      });
      setItems((prev) =>
        prev.map((row) => (row.id === item.id ? summaryFromDetail(row, updated) : row)),
      );
      onWorkItemUpdated(updated);
      onShowToast(
        `Updated ${updated.workItemKey} status to ${WORK_ITEM_STATUS_META[updated.status].label}.`,
      );
      if (statusFilter && updated.status !== statusFilter) {
        setManualRefreshNonce((n) => n + 1);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setConflictBanner(
          `${item.workItemKey} was modified by another user while you were viewing it. The latest status has been refreshed.`,
        );
        onShowToast(
          `Conflict (409): refreshed latest state for ${item.workItemKey}.`,
          'warning',
        );
        try {
          const latest = await getWorkItemByIdApi(item.id);
          setItems((prev) =>
            prev.map((row) => (row.id === item.id ? summaryFromDetail(row, latest) : row)),
          );
          onWorkItemUpdated(latest);
        } catch {
          setManualRefreshNonce((n) => n + 1);
        }
      } else if (err instanceof ApiError) {
        onShowToast(err.message, 'error');
      } else {
        onShowToast('Failed to update work item status.', 'error');
      }
    } finally {
      setUpdatingStatusId(null);
    }
  }

  const headerMeta = VIEW_HEADERS[issuesView];
  const HeaderIcon = headerMeta.icon;

  return (
    <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-slate-50">
      {/* Header & Toolbar */}
      <div className="border-b border-slate-200 bg-white px-5 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 ring-1 ring-indigo-200/80">
              <HeaderIcon className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-semibold text-slate-900">{headerMeta.title}</h1>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                  {items.length} {items.length === 1 ? 'item' : 'items'}
                </span>
                {isRefreshing && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" />
                )}
              </div>
              <p className="text-xs text-slate-500">{headerMeta.subtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setManualRefreshNonce((n) => n + 1)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              title="Refresh work items"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            <button
              type="button"
              disabled={!canEditWorkItems}
              onClick={() => onOpenCreate(issuesView === 'bugs' ? 'Bug' : undefined)}
              title={
                canEditWorkItems
                  ? 'Create a new work item'
                  : 'Viewers have read-only access and cannot create work items'
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New Work Item</span>
            </button>
          </div>
        </div>

        {/* Search & Facet Filters */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <div className="relative min-w-52 flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={`Search ${project.code}-123 or title...`}
              aria-label="Search work items"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 outline-none focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-100"
            />
          </div>

          <select
            aria-label="Filter by type"
            value={typeFilter}
            onChange={(e) => handleTypeFilterChange(e.target.value as WorkItemType | '')}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          >
            <option value="">All Types</option>
            {WORK_ITEM_TYPE_OPTIONS.map((t) => (
              <option key={t} value={t}>
                {WORK_ITEM_TYPE_META[t].label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as WorkItemStatus | '')}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          >
            <option value="">All Statuses</option>
            {WORK_ITEM_STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {WORK_ITEM_STATUS_META[s].label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as WorkItemPriority | '')}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          >
            <option value="">All Priorities</option>
            {WORK_ITEM_PRIORITY_OPTIONS.map((p) => (
              <option key={p} value={p}>
                {WORK_ITEM_PRIORITY_META[p].label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by assignee"
            value={assigneeFilter}
            onChange={(e) => handleAssigneeFilterChange(e.target.value)}
            className="max-w-48 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          >
            <option value="">All Assignees</option>
            <option value="unassigned">Unassigned</option>
            {assigneeDropdownOptions.map((opt) => (
              <option key={opt.userId} value={String(opt.userId)}>
                {opt.label}
              </option>
            ))}
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            >
              <X className="h-3.5 w-3.5" />
              <span>Clear filters</span>
            </button>
          )}
        </div>
      </div>

      {/* Table Body */}
      <div className="tcm-scroll flex-1 overflow-y-auto p-5">
        {conflictBanner && (
          <div
            role="alert"
            className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
              <span>{conflictBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setConflictBanner(null)}
              className="rounded p-1 text-amber-700 hover:bg-amber-100"
              aria-label="Dismiss conflict notice"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {loadError && (
          <div
            role="alert"
            className="mb-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{loadError}</span>
          </div>
        )}

        {isLoading ? (
          <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-16 text-xs text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-indigo-600" />
            <span>Loading work items...</span>
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <HeaderIcon className="h-5 w-5" />
            </div>
            <p className="text-sm font-medium text-slate-900">
              {hasActiveFilters ? 'No matching work items' : 'No work items yet'}
            </p>
            <p className="mt-1 max-w-md text-xs text-slate-500">
              {hasActiveFilters
                ? 'Try clearing or adjusting your search and filter criteria.'
                : `Create the first Epic, Requirement, Story, Task, or Bug in ${project.code}.`}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Clear filters
                </button>
              )}
              {canEditWorkItems && (
                <button
                  type="button"
                  onClick={() => onOpenCreate(issuesView === 'bugs' ? 'Bug' : undefined)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-indigo-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>New Work Item</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                    <th className="w-28 px-3 py-2.5">Type</th>
                    <th className="w-28 px-2 py-2.5">Key</th>
                    <th className="px-2 py-2.5">Title</th>
                    <th className="w-36 px-2 py-2.5">Status</th>
                    <th className="w-28 px-2 py-2.5">Priority</th>
                    <th className="w-44 px-3 py-2.5">Assignee</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((item) => {
                    const typeMeta = WORK_ITEM_TYPE_META[item.type];
                    const TypeIcon = typeMeta.icon;
                    const statusMeta = WORK_ITEM_STATUS_META[item.status];
                    const priorityMeta = WORK_ITEM_PRIORITY_META[item.priority];
                    const isSelected = selectedWorkItemId === item.id;
                    const isBusyStatus = updatingStatusId === item.id;

                    return (
                      <tr
                        key={item.id}
                        onClick={() => onOpenWorkItem(item.id)}
                        className={`group cursor-pointer transition-colors ${
                          isSelected ? 'bg-indigo-50/70 hover:bg-indigo-50' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="px-3 py-2 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium ${typeMeta.badgeClass}`}
                          >
                            <TypeIcon className={`h-3 w-3 ${typeMeta.iconClass}`} />
                            <span>{typeMeta.label}</span>
                          </span>
                        </td>

                        <td className="px-2 py-2 whitespace-nowrap">
                          <span className="inline-block rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                            {item.workItemKey}
                          </span>
                        </td>

                        <td className="max-w-lg px-2 py-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate font-medium text-slate-900 group-hover:text-indigo-700">
                              {item.title}
                            </span>

                            {item.parentKey && (
                              <span
                                className="inline-flex shrink-0 items-center rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-600"
                                title={
                                  item.parentTitle
                                    ? `Parent: ${item.parentKey} — ${item.parentTitle}`
                                    : `Parent: ${item.parentKey}`
                                }
                              >
                                ↳ {item.parentKey}
                              </span>
                            )}

                            {item.childCount > 0 && (
                              <span
                                className="inline-flex shrink-0 items-center gap-0.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600"
                                title={`${item.childCount} child ${item.childCount === 1 ? 'item' : 'items'}`}
                              >
                                <GitBranch className="h-3 w-3 text-slate-400" />
                                {item.childCount}
                              </span>
                            )}

                            {item.commentCount > 0 && (
                              <span
                                className="inline-flex shrink-0 items-center gap-0.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600"
                                title={`${item.commentCount} ${item.commentCount === 1 ? 'comment' : 'comments'}`}
                              >
                                <MessageSquare className="h-3 w-3 text-slate-400" />
                                {item.commentCount}
                              </span>
                            )}

                            {item.linkedTestCaseCount > 0 && (
                              <span
                                className="inline-flex shrink-0 items-center gap-0.5 rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700"
                                title={`${item.linkedTestCaseCount} linked test ${item.linkedTestCaseCount === 1 ? 'case' : 'cases'}`}
                              >
                                <Link2 className="h-3 w-3 text-indigo-500" />
                                {item.linkedTestCaseCount}
                              </span>
                            )}
                          </div>
                        </td>

                        <td
                          className="px-2 py-2 whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {canEditWorkItems ? (
                            <div className="inline-flex items-center gap-1.5">
                              <select
                                aria-label={`Status for ${item.workItemKey}`}
                                disabled={isBusyStatus}
                                value={item.status}
                                onChange={(e) =>
                                  void handleInlineStatusChange(
                                    item,
                                    e.target.value as WorkItemStatus,
                                  )
                                }
                                className={`rounded-md border px-2 py-1 text-[11px] font-medium outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:opacity-60 ${statusMeta.selectClass}`}
                              >
                                {WORK_ITEM_STATUS_OPTIONS.map((opt) => (
                                  <option key={opt} value={opt}>
                                    {WORK_ITEM_STATUS_META[opt].label}
                                  </option>
                                ))}
                              </select>
                              {isBusyStatus && (
                                <Loader2 className="h-3 w-3 animate-spin text-indigo-600" />
                              )}
                            </div>
                          ) : (
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${statusMeta.badgeClass}`}
                            >
                              <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`} />
                              {statusMeta.label}
                            </span>
                          )}
                        </td>

                        <td className="px-2 py-2 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${priorityMeta.badgeClass}`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${priorityMeta.dotClass}`}
                            />
                            {priorityMeta.label}
                          </span>
                        </td>

                        <td className="px-3 py-2 whitespace-nowrap">
                          {item.assigneeName ? (
                            <div className="flex items-center gap-2">
                              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-[10px] font-semibold text-indigo-700">
                                {getUserInitials(item.assigneeName)}
                              </span>
                              <span className="max-w-32 truncate text-slate-700">
                                {item.assigneeName}
                              </span>
                            </div>
                          ) : (
                            <span className="text-slate-400">Unassigned</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
