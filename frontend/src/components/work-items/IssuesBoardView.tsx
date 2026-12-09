import {
  AlertCircle,
  AlertTriangle,
  Columns3,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  UserCheck,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { ApiError } from '../../api/client';
import { getWorkItemsApi, updateWorkItemStatusApi } from '../../api/workItems';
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
  summaryFromWorkItemDetail,
  WORK_ITEM_PRIORITY_META,
  WORK_ITEM_PRIORITY_OPTIONS,
  WORK_ITEM_STATUS_META,
  WORK_ITEM_STATUS_OPTIONS,
  WORK_ITEM_TYPE_META,
  WORK_ITEM_TYPE_OPTIONS,
} from '../../utils/workItemBadges';
import { KanbanCard } from './KanbanCard';

interface IssuesBoardViewProps {
  project: ProjectDto;
  members: ProjectMemberDto[];
  canEditWorkItems: boolean;
  selectedWorkItemId: number | null;
  refreshNonce: number;
  patchedDetail: WorkItemDetailDto | null;
  commentCountPatch: { workItemId: number; count: number; nonce: number } | null;
  linkedTestCountPatch: { workItemId: number; count: number; nonce: number } | null;
  deletedItemPatch: { workItemId: number; nonce: number } | null;
  onOpenWorkItem: (workItemId: number) => void;
  onOpenCreate: (defaultType?: WorkItemType) => void;
  onWorkItemUpdated: (updated: WorkItemDetailDto) => void;
  onShowToast: (message: string, tone?: 'success' | 'warning' | 'error') => void;
}

/**
 * Fixed-status 5-column Kanban Board with optimistic drag-and-drop and 409 Conflict recovery.
 */
export function IssuesBoardView({
  project,
  members,
  canEditWorkItems,
  selectedWorkItemId,
  refreshNonce,
  patchedDetail,
  commentCountPatch,
  linkedTestCountPatch,
  deletedItemPatch,
  onOpenWorkItem,
  onOpenCreate,
  onWorkItemUpdated,
  onShowToast,
}: IssuesBoardViewProps) {
  const { user: currentUser } = useAuth();

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<WorkItemType | ''>('');
  const [priorityFilter, setPriorityFilter] = useState<WorkItemPriority | ''>('');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('');

  const [items, setItems] = useState<WorkItemSummaryDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [conflictBanner, setConflictBanner] = useState<string | null>(null);
  const [manualRefreshNonce, setManualRefreshNonce] = useState(0);

  const [draggedItemId, setDraggedItemId] = useState<number | null>(null);
  const [dragOverStatus, setDragOverStatus] = useState<WorkItemStatus | null>(null);
  const [movingItemIds, setMovingItemIds] = useState<Set<number>>(() => new Set());

  const hasLoadedOnceRef = useRef(false);
  const prevProjectIdRef = useRef(project.id);

  // Debounce search input
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Reset filters when switching projects
  useEffect(() => {
    if (prevProjectIdRef.current !== project.id) {
      prevProjectIdRef.current = project.id;
      hasLoadedOnceRef.current = false;
      setItems([]);
      setSearchInput('');
      setDebouncedSearch('');
      setTypeFilter('');
      setPriorityFilter('');
      setAssigneeFilter('');
      setConflictBanner(null);
      setDraggedItemId(null);
      setDragOverStatus(null);
    }
  }, [project.id]);

  // Patch item in-place when edited/reloaded in drawer
  useEffect(() => {
    if (!patchedDetail) return;
    setItems((prev) =>
      prev.map((row) =>
        row.id === patchedDetail.id ? summaryFromWorkItemDetail(row, patchedDetail) : row,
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

  // Remove deleted item immediately from board
  useEffect(() => {
    if (!deletedItemPatch) return;
    setItems((prev) => prev.filter((row) => row.id !== deletedItemPatch.workItemId));
  }, [deletedItemPatch]);

  const fetchBoardItems = useCallback(
    (signal?: AbortSignal) => {
      const isUnassigned = assigneeFilter === 'unassigned';
      const parsedAssignee =
        !isUnassigned && assigneeFilter !== '' ? Number(assigneeFilter) : null;

      return getWorkItemsApi(
        project.id,
        {
          type: typeFilter,
          priority: priorityFilter,
          unassigned: isUnassigned,
          assigneeUserId:
            parsedAssignee !== null && Number.isFinite(parsedAssignee) ? parsedAssignee : null,
          search: debouncedSearch,
        },
        signal,
      );
    },
    [project.id, typeFilter, priorityFilter, assigneeFilter, debouncedSearch],
  );

  useEffect(() => {
    const controller = new AbortController();
    if (hasLoadedOnceRef.current) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }
    setLoadError(null);

    fetchBoardItems(controller.signal)
      .then((rows) => {
        if (controller.signal.aborted) return;
        setItems(rows);
        hasLoadedOnceRef.current = true;
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setLoadError(err instanceof ApiError ? err.message : 'Unable to load board items.');
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
          setIsRefreshing(false);
        }
      });

    return () => controller.abort();
  }, [fetchBoardItems, refreshNonce, manualRefreshNonce]);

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

  const isMyIssuesActive = Boolean(currentUser && assigneeFilter === String(currentUser.id));

  const hasActiveFilters =
    searchInput.trim().length > 0 ||
    typeFilter !== '' ||
    priorityFilter !== '' ||
    assigneeFilter !== '';

  function handleToggleMyIssues() {
    if (!currentUser) return;
    setAssigneeFilter((prev) =>
      prev === String(currentUser.id) ? '' : String(currentUser.id),
    );
  }

  function handleClearFilters() {
    setSearchInput('');
    setDebouncedSearch('');
    setTypeFilter('');
    setPriorityFilter('');
    setAssigneeFilter('');
  }

  const columns = useMemo(() => {
    const grouped: Record<WorkItemStatus, WorkItemSummaryDto[]> = {
      Backlog: [],
      ToDo: [],
      InProgress: [],
      InReview: [],
      Done: [],
    };
    for (const item of items) {
      grouped[item.status].push(item);
    }
    return grouped;
  }, [items]);

  const draggedItem = useMemo(
    () => (draggedItemId !== null ? items.find((i) => i.id === draggedItemId) ?? null : null),
    [items, draggedItemId],
  );

  const handleMoveStatus = useCallback(
    async (item: WorkItemSummaryDto, targetStatus: WorkItemStatus) => {
      if (!canEditWorkItems || item.status === targetStatus || movingItemIds.has(item.id)) {
        return;
      }

      const previousStatus = item.status;
      setConflictBanner(null);
      setMovingItemIds((prev) => {
        const next = new Set(prev);
        next.add(item.id);
        return next;
      });

      // Optimistic move
      setItems((prev) =>
        prev.map((row) => (row.id === item.id ? { ...row, status: targetStatus } : row)),
      );

      try {
        const updated = await updateWorkItemStatusApi(item.id, {
          status: targetStatus,
          rowVersion: item.rowVersion,
        });

        // Update stored rowVersion & metadata immediately so a second drag works seamlessly
        setItems((prev) =>
          prev.map((row) =>
            row.id === item.id ? summaryFromWorkItemDetail(row, updated) : row,
          ),
        );
        onWorkItemUpdated(updated);
        onShowToast(
          `Moved ${updated.workItemKey} to ${WORK_ITEM_STATUS_META[updated.status].label}.`,
        );
      } catch (err) {
        // Revert optimistic move
        setItems((prev) =>
          prev.map((row) => (row.id === item.id ? { ...row, status: previousStatus } : row)),
        );

        if (err instanceof ApiError && err.status === 409) {
          setConflictBanner(
            `${item.workItemKey} was modified by another user. Your move was reverted and the board has been refreshed with the latest state.`,
          );
          onShowToast(
            `Conflict (409): ${item.workItemKey} was modified concurrently. Refreshing board…`,
            'warning',
          );
          setManualRefreshNonce((n) => n + 1);
        } else if (err instanceof ApiError) {
          onShowToast(err.message, 'error');
        } else {
          onShowToast(`Unable to move ${item.workItemKey}.`, 'error');
        }
      } finally {
        setMovingItemIds((prev) => {
          const next = new Set(prev);
          next.delete(item.id);
          return next;
        });
      }
    },
    [canEditWorkItems, movingItemIds, onWorkItemUpdated, onShowToast],
  );

  function handleCardDragStart(e: DragEvent<HTMLDivElement>, item: WorkItemSummaryDto) {
    if (!canEditWorkItems) return;
    setDraggedItemId(item.id);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(item.id));
  }

  function handleCardDragEnd() {
    setDraggedItemId(null);
    setDragOverStatus(null);
  }

  function handleColumnDragOver(e: DragEvent<HTMLElement>, colStatus: WorkItemStatus) {
    if (!canEditWorkItems || draggedItemId === null) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverStatus !== colStatus) {
      setDragOverStatus(colStatus);
    }
  }

  function handleColumnDragLeave(e: DragEvent<HTMLElement>, colStatus: WorkItemStatus) {
    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
      if (dragOverStatus === colStatus) {
        setDragOverStatus(null);
      }
    }
  }

  function handleColumnDrop(e: DragEvent<HTMLElement>, colStatus: WorkItemStatus) {
    e.preventDefault();
    setDragOverStatus(null);

    if (!canEditWorkItems) return;

    const rawId = e.dataTransfer.getData('text/plain');
    const parsedId = draggedItemId ?? (rawId ? Number(rawId) : null);
    setDraggedItemId(null);

    if (!parsedId || !Number.isFinite(parsedId)) return;
    const item = items.find((i) => i.id === parsedId);
    if (!item || item.status === colStatus) return;

    void handleMoveStatus(item, colStatus);
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-slate-50">
      {/* Header & Toolbar */}
      <div className="shrink-0 border-b border-slate-200 bg-white px-6 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100">
              <Columns3 className="h-4.5 w-4.5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-semibold text-slate-900">Board</h1>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                  {items.length}
                </span>
                {!canEditWorkItems && (
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500 ring-1 ring-slate-200">
                    Read-only
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">
                {canEditWorkItems
                  ? 'Drag cards across columns or use the quick-move menu to update workflow status.'
                  : 'Fixed-status Kanban board view for this project.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setManualRefreshNonce((n) => n + 1)}
              disabled={isLoading || isRefreshing}
              title="Refresh board"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>

            {canEditWorkItems && (
              <button
                type="button"
                onClick={() => onOpenCreate()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700"
              >
                <Plus className="h-3.5 w-3.5" />
                New Work Item
              </button>
            )}
          </div>
        </div>

        {/* Filter Bar */}
        <div className="mt-3.5 flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search key or title (e.g. CORE-12)..."
              className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-7 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <select
            aria-label="Filter by type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as WorkItemType | '')}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          >
            <option value="">Type: All</option>
            {WORK_ITEM_TYPE_OPTIONS.map((t) => (
              <option key={t} value={t}>
                {WORK_ITEM_TYPE_META[t].label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as WorkItemPriority | '')}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          >
            <option value="">Priority: All</option>
            {WORK_ITEM_PRIORITY_OPTIONS.map((p) => (
              <option key={p} value={p}>
                {WORK_ITEM_PRIORITY_META[p].label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by assignee"
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            className="max-w-[180px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          >
            <option value="">Assignee: All</option>
            <option value="unassigned">Unassigned</option>
            {assigneeDropdownOptions.map((opt) => (
              <option key={opt.userId} value={String(opt.userId)}>
                {opt.label}
              </option>
            ))}
          </select>

          {currentUser && (
            <button
              type="button"
              onClick={handleToggleMyIssues}
              aria-pressed={isMyIssuesActive}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                isMyIssuesActive
                  ? 'border-indigo-300 bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <UserCheck className="h-3.5 w-3.5" />
              My Issues
            </button>
          )}

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
              Clear filters
            </button>
          )}
        </div>
      </div>

      {/* 409 Conflict Banner */}
      {conflictBanner && (
        <div className="mx-6 mt-3 flex shrink-0 items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-900">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
            <span>{conflictBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setConflictBanner(null)}
            aria-label="Dismiss conflict notice"
            className="text-amber-700 hover:text-amber-900"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Board Body */}
      <div className="min-h-0 flex-1 overflow-x-auto overflow-y-hidden p-4 sm:px-6">
        {isLoading ? (
          <div className="flex h-full items-center justify-center rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center gap-2 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
              Loading board…
            </div>
          </div>
        ) : loadError ? (
          <div className="flex h-full flex-col items-center justify-center rounded-xl border border-red-200 bg-red-50 p-6 text-center">
            <AlertCircle className="h-6 w-6 text-red-600" />
            <p className="mt-2 text-sm font-semibold text-red-900">Unable to load board</p>
            <p className="mt-1 text-xs text-red-700">{loadError}</p>
            <button
              type="button"
              onClick={() => setManualRefreshNonce((n) => n + 1)}
              className="mt-3 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
            >
              Try Again
            </button>
          </div>
        ) : (
          <div className="flex h-full min-w-max gap-3.5">
            {WORK_ITEM_STATUS_OPTIONS.map((colStatus) => {
              const meta = WORK_ITEM_STATUS_META[colStatus];
              const colItems = columns[colStatus];
              const isDropTarget =
                canEditWorkItems &&
                dragOverStatus === colStatus &&
                draggedItem !== null &&
                draggedItem.status !== colStatus;

              return (
                <section
                  key={colStatus}
                  aria-label={`${meta.label} column`}
                  onDragOver={(e) => handleColumnDragOver(e, colStatus)}
                  onDragLeave={(e) => handleColumnDragLeave(e, colStatus)}
                  onDrop={(e) => handleColumnDrop(e, colStatus)}
                  className={`flex h-full w-[272px] shrink-0 flex-col rounded-xl border transition-colors lg:w-auto lg:min-w-[248px] lg:flex-1 ${
                    isDropTarget
                      ? 'border-indigo-400 bg-indigo-50/70 ring-2 ring-indigo-300/80'
                      : 'border-slate-200/90 bg-slate-100/75'
                  }`}
                >
                  {/* Column Header */}
                  <div className="flex shrink-0 items-center justify-between border-b border-slate-200/80 px-3 py-2.5">
                    <div className="flex items-center gap-2">
                      <span className={`h-2.5 w-2.5 rounded-full ${meta.dotClass}`} />
                      <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-700">
                        {meta.label}
                      </h2>
                    </div>
                    <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200/80">
                      {colItems.length}
                    </span>
                  </div>

                  {/* Column Cards */}
                  <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-2.5">
                    {colItems.length === 0 ? (
                      <div
                        className={`flex h-24 items-center justify-center rounded-lg border border-dashed text-center text-xs ${
                          isDropTarget
                            ? 'border-indigo-300 bg-indigo-50/60 font-medium text-indigo-700'
                            : 'border-slate-300/80 text-slate-400'
                        }`}
                      >
                        {isDropTarget ? `Drop to move to ${meta.label}` : 'No items'}
                      </div>
                    ) : (
                      colItems.map((item) => (
                        <KanbanCard
                          key={item.id}
                          item={item}
                          canEditWorkItems={canEditWorkItems}
                          isSelected={selectedWorkItemId === item.id}
                          isDragging={draggedItemId === item.id}
                          isMoving={movingItemIds.has(item.id)}
                          onOpen={onOpenWorkItem}
                          onDragStart={handleCardDragStart}
                          onDragEnd={handleCardDragEnd}
                          onMoveStatus={handleMoveStatus}
                        />
                      ))
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
