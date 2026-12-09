import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  Bug,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Link2,
  Loader2,
  Plus,
  Search,
  Server,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ApiError } from '../../api/client';
import {
  createBugFromTestRunItemApi,
  getBugSuggestionsApi,
  linkTestRunItemBugApi,
} from '../../api/testRunItemBugs';
import { getWorkItemsApi } from '../../api/workItems';
import { useAuth } from '../../context/AuthContext';
import type {
  BugSuggestionDto,
  ProjectMemberDto,
  TestRunDetailDto,
  TestRunItemDto,
  WorkItemDetailDto,
  WorkItemPriority,
  WorkItemStatus,
  WorkItemSummaryDto,
} from '../../types/api';
import {
  BUG_DESCRIPTION_MAX_LENGTH,
  BUG_TITLE_MAX_LENGTH,
  buildDefaultBugDescription,
  buildDefaultBugTitle,
} from '../../utils/bugReport';
import {
  formatWorkItemDateTime,
  WORK_ITEM_PRIORITY_META,
  WORK_ITEM_PRIORITY_OPTIONS,
  WORK_ITEM_STATUS_META,
} from '../../utils/workItemBadges';

interface CreateOrLinkBugModalProps {
  projectId: number;
  run: Pick<TestRunDetailDto, 'id' | 'name' | 'environment'>;
  item: TestRunItemDto;
  members: ProjectMemberDto[];
  workItemCatalog: WorkItemSummaryDto[];
  onClose: () => void;
  onLinked: (updatedItem: TestRunItemDto) => void;
  onCreated: (created: WorkItemDetailDto) => void;
  onOpenWorkItem: (workItemId: number) => void;
}

interface BugRowData {
  id: number;
  workItemKey: string;
  title: string;
  status: WorkItemStatus;
  priority: WorkItemPriority;
  assigneeName: string | null;
  linkedFailureCount?: number;
  isLinkedToTestCase?: boolean;
  updatedAt: string;
}

const inputClass =
  'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50 disabled:text-slate-600';

const selectClass =
  'w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50';

/**
 * One-click fail-to-bug modal: shows duplicate bug suggestions, lets the user search/link any
 * existing project Bug, or create a new pre-filled Bug linked to the failed run item.
 */
export function CreateOrLinkBugModal({
  projectId,
  run,
  item,
  members,
  workItemCatalog,
  onClose,
  onLinked,
  onCreated,
  onOpenWorkItem,
}: CreateOrLinkBugModalProps) {
  const { user: currentUser } = useAuth();

  const [suggestions, setSuggestions] = useState<BugSuggestionDto[]>([]);
  const [isLoadingSuggestions, setIsLoadingSuggestions] = useState(true);
  const [suggestionsError, setSuggestionsError] = useState<string | null>(null);

  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [searchResults, setSearchResults] = useState<WorkItemSummaryDto[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [isCreateOpen, setIsCreateOpen] = useState(true);
  const [title, setTitle] = useState(() => buildDefaultBugTitle(item));
  const [description, setDescription] = useState(() => buildDefaultBugDescription(run, item));
  const [priority, setPriority] = useState<WorkItemPriority>('High');
  const [assigneeUserId, setAssigneeUserId] = useState<number | null>(null);
  const [parentId, setParentId] = useState<number | null>(null);
  const [linkToTestCase, setLinkToTestCase] = useState(item.testCaseId !== null);

  const [linkingId, setLinkingId] = useState<number | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [createdBug, setCreatedBug] = useState<WorkItemDetailDto | null>(null);

  const isBusy = linkingId !== null || isCreating;

  // Load duplicate suggestions on open
  useEffect(() => {
    const controller = new AbortController();
    setIsLoadingSuggestions(true);
    setSuggestionsError(null);
    getBugSuggestionsApi(item.id, controller.signal)
      .then((list) => {
        if (controller.signal.aborted) return;
        setSuggestions(list);
        // Collapse the create form by default when duplicates exist, to nudge linking first.
        setIsCreateOpen(list.length === 0);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setSuggestionsError(
          err instanceof ApiError ? err.message : 'Unable to load existing bug suggestions.',
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoadingSuggestions(false);
        }
      });
    return () => controller.abort();
  }, [item.id]);

  // Debounced bug search
  useEffect(() => {
    if (!isSearchOpen) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setIsSearching(true);
      setSearchError(null);
      getWorkItemsApi(projectId, { type: 'Bug', search: searchTerm }, controller.signal)
        .then((list) => {
          if (!controller.signal.aborted) {
            setSearchResults(list);
          }
        })
        .catch((err) => {
          if (controller.signal.aborted) return;
          setSearchError(err instanceof ApiError ? err.message : 'Unable to search bugs.');
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setIsSearching(false);
          }
        });
    }, 300);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [isSearchOpen, projectId, searchTerm]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && !isBusy) {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isBusy, onClose]);

  const suggestionIds = useMemo(() => new Set(suggestions.map((s) => s.id)), [suggestions]);

  const filteredSearchResults = useMemo(
    () => searchResults.filter((r) => !suggestionIds.has(r.id)).slice(0, 25),
    [searchResults, suggestionIds],
  );

  const assigneeOptions = useMemo(() => {
    const activeMembers = members.filter((m) => m.isActive);
    const seen = new Set(activeMembers.map((m) => m.userId));
    const options = activeMembers.map((m) => ({
      userId: m.userId,
      label: `${m.fullName} (${m.role})${m.userId === currentUser?.id ? ' — You' : ''}`,
    }));
    if (currentUser && currentUser.systemRole === 'Admin' && !seen.has(currentUser.id)) {
      options.push({
        userId: currentUser.id,
        label: `${currentUser.fullName} (System Admin — You)`,
      });
    }
    return options;
  }, [members, currentUser]);

  const parentOptions = useMemo(
    () =>
      workItemCatalog
        .filter((w) => w.type !== 'Bug')
        .sort((a, b) => a.workItemNumber - b.workItemNumber),
    [workItemCatalog],
  );

  async function handleLink(workItemId: number) {
    if (isBusy) return;
    setLinkingId(workItemId);
    setActionError(null);
    try {
      const updated = await linkTestRunItemBugApi(item.id, { workItemId });
      onLinked(updated);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Failed to link bug.');
    } finally {
      setLinkingId(null);
    }
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (isBusy) return;
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setActionError('Bug title is required.');
      return;
    }
    setIsCreating(true);
    setActionError(null);
    try {
      const created = await createBugFromTestRunItemApi(item.id, {
        title: trimmedTitle,
        description: description.trim() || null,
        priority,
        assigneeUserId,
        parentId,
        linkToTestCase: item.testCaseId !== null && linkToTestCase,
      });
      setCreatedBug(created);
      onCreated(created);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Failed to create bug.');
    } finally {
      setIsCreating(false);
    }
  }

  function renderBugRow(row: BugRowData) {
    const statusMeta = WORK_ITEM_STATUS_META[row.status];
    const priorityMeta = WORK_ITEM_PRIORITY_META[row.priority];
    const isDone = row.status === 'Done';
    const isLinking = linkingId === row.id;

    return (
      <div
        key={row.id}
        className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 ${
          isDone ? 'bg-slate-50/60' : 'bg-white'
        }`}
      >
        <div className={`min-w-0 flex-1 space-y-1 ${isDone ? 'opacity-70' : ''}`}>
          <div className="flex min-w-0 items-center gap-2">
            <Bug className="h-3.5 w-3.5 shrink-0 text-rose-600" />
            <button
              type="button"
              onClick={() => onOpenWorkItem(row.id)}
              className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700 hover:bg-indigo-50 hover:text-indigo-700"
              title="Inspect bug"
            >
              {row.workItemKey}
            </button>
            <span className="truncate text-xs font-medium text-slate-800" title={row.title}>
              {row.title}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500">
            <span className={`rounded-full px-2 py-0.5 font-medium ${statusMeta.badgeClass}`}>
              {statusMeta.label}
            </span>
            <span className={`rounded-full px-2 py-0.5 font-medium ${priorityMeta.badgeClass}`}>
              {priorityMeta.label}
            </span>
            {row.linkedFailureCount !== undefined && (
              <span className="rounded-full bg-red-50 px-2 py-0.5 font-semibold text-red-700 ring-1 ring-red-200">
                {row.linkedFailureCount} {row.linkedFailureCount === 1 ? 'failure' : 'failures'}
              </span>
            )}
            {row.isLinkedToTestCase && (
              <span className="inline-flex items-center gap-0.5 rounded-full bg-indigo-50 px-2 py-0.5 font-medium text-indigo-700 ring-1 ring-indigo-200">
                <Link2 className="h-2.5 w-2.5" />
                Linked to test case
              </span>
            )}
            <span>{row.assigneeName ? `Assignee: ${row.assigneeName}` : 'Unassigned'}</span>
            <span>• Updated {formatWorkItemDateTime(row.updatedAt)}</span>
          </div>
        </div>
        <button
          type="button"
          disabled={isBusy}
          onClick={() => void handleLink(row.id)}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isLinking ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Link2 className="h-3.5 w-3.5" />
          )}
          <span>Link to Existing Bug</span>
        </button>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={`Log bug for ${item.caseKeySnapshot}`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isBusy) {
          onClose();
        }
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 ring-1 ring-rose-200">
                <Bug className="h-3 w-3" />
                Log Bug
              </span>
              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                {item.caseKeySnapshot}
              </span>
              <h2 className="truncate text-sm font-semibold text-slate-900">{item.titleSnapshot}</h2>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
              <span>Run: {run.name}</span>
              {run.environment && (
                <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 font-medium text-slate-700">
                  <Server className="h-3 w-3 text-slate-500" />
                  {run.environment}
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isBusy}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {createdBug ? (
          /* Success Panel */
          <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
            <CheckCircle2 className="h-10 w-10 text-emerald-600" />
            <div>
              <div className="text-sm font-semibold text-slate-900">
                Bug{' '}
                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono">
                  {createdBug.workItemKey}
                </span>{' '}
                created and linked
              </div>
              <p className="mt-1 text-xs text-slate-500">{createdBug.title}</p>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 bg-white px-4 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Done
              </button>
              <button
                type="button"
                onClick={() => onOpenWorkItem(createdBug.id)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-indigo-700"
              >
                <ArrowUpRight className="h-3.5 w-3.5" />
                <span>Open Bug</span>
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleCreate} className="flex min-h-0 flex-1 flex-col">
            <div className="tcm-scroll flex-1 space-y-4 overflow-y-auto p-5">
              {actionError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{actionError}</span>
                </div>
              )}

              {/* A. Duplicate Suggestions */}
              {isLoadingSuggestions ? (
                <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-500">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" />
                  <span>Checking for existing bugs on this test case...</span>
                </div>
              ) : suggestionsError ? (
                <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{suggestionsError}</span>
                </div>
              ) : suggestions.length > 0 ? (
                <section className="overflow-hidden rounded-xl border border-amber-200">
                  <div className="flex items-start gap-2 border-b border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <div>
                      <div className="font-semibold">
                        Possible duplicates — {suggestions.length} existing{' '}
                        {suggestions.length === 1 ? 'bug matches' : 'bugs match'} this test case
                      </div>
                      <p className="mt-0.5 text-[11px] text-amber-800">
                        Link to an existing bug instead of creating a duplicate.
                      </p>
                    </div>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {suggestions.map((s) =>
                      renderBugRow({
                        id: s.id,
                        workItemKey: s.workItemKey,
                        title: s.title,
                        status: s.status,
                        priority: s.priority,
                        assigneeName: s.assigneeName,
                        linkedFailureCount: s.linkedFailureCount,
                        isLinkedToTestCase: s.isLinkedToTestCase,
                        updatedAt: s.updatedAt,
                      }),
                    )}
                  </div>
                </section>
              ) : null}

              {/* B. Search Other Bugs */}
              <section className="rounded-xl border border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsSearchOpen((v) => !v)}
                  className="flex w-full items-center gap-2 px-3.5 py-2.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {isSearchOpen ? (
                    <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                  )}
                  <Search className="h-3.5 w-3.5 text-slate-500" />
                  <span>Search other bugs in this project</span>
                </button>
                {isSearchOpen && (
                  <div className="space-y-2 border-t border-slate-200 p-3">
                    <div className="relative">
                      <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        autoFocus
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="Search bugs by key or title..."
                        className={`${inputClass} pl-8`}
                      />
                    </div>
                    {searchError ? (
                      <div className="text-xs text-red-600">{searchError}</div>
                    ) : isSearching ? (
                      <div className="flex items-center gap-2 px-1 py-2 text-xs text-slate-500">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" />
                        <span>Searching...</span>
                      </div>
                    ) : filteredSearchResults.length === 0 ? (
                      <div className="px-1 py-2 text-xs text-slate-500">No other bugs found.</div>
                    ) : (
                      <div className="max-h-64 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
                        {filteredSearchResults.map((r) =>
                          renderBugRow({
                            id: r.id,
                            workItemKey: r.workItemKey,
                            title: r.title,
                            status: r.status,
                            priority: r.priority,
                            assigneeName: r.assigneeName,
                            updatedAt: r.updatedAt,
                          }),
                        )}
                      </div>
                    )}
                  </div>
                )}
              </section>

              {/* C. Create New Bug */}
              <section className="rounded-xl border border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen((v) => !v)}
                  className="flex w-full items-center gap-2 px-3.5 py-2.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {isCreateOpen ? (
                    <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                  )}
                  <Plus className="h-3.5 w-3.5 text-slate-500" />
                  <span>Create new bug</span>
                </button>

                {isCreateOpen && (
                  <div className="space-y-3 border-t border-slate-200 p-3.5">
                    <div>
                      <label htmlFor="bug-title" className="mb-1 block text-xs font-medium text-slate-700">
                        Title <span className="text-red-500">*</span>
                      </label>
                      <input
                        id="bug-title"
                        type="text"
                        required
                        maxLength={BUG_TITLE_MAX_LENGTH}
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        className={inputClass}
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div>
                        <label htmlFor="bug-priority" className="mb-1 block text-xs font-medium text-slate-700">
                          Priority
                        </label>
                        <select
                          id="bug-priority"
                          value={priority}
                          onChange={(e) => setPriority(e.target.value as WorkItemPriority)}
                          className={selectClass}
                        >
                          {WORK_ITEM_PRIORITY_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {WORK_ITEM_PRIORITY_META[opt].label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label htmlFor="bug-assignee" className="mb-1 block text-xs font-medium text-slate-700">
                          Assignee
                        </label>
                        <select
                          id="bug-assignee"
                          value={assigneeUserId === null ? '' : String(assigneeUserId)}
                          onChange={(e) =>
                            setAssigneeUserId(e.target.value ? Number(e.target.value) : null)
                          }
                          className={selectClass}
                        >
                          <option value="">Unassigned</option>
                          {assigneeOptions.map((opt) => (
                            <option key={opt.userId} value={opt.userId}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label htmlFor="bug-parent" className="mb-1 block text-xs font-medium text-slate-700">
                          Parent (optional)
                        </label>
                        <select
                          id="bug-parent"
                          value={parentId === null ? '' : String(parentId)}
                          onChange={(e) => setParentId(e.target.value ? Number(e.target.value) : null)}
                          className={selectClass}
                        >
                          <option value="">No Parent</option>
                          {parentOptions.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {`${opt.workItemKey} — ${opt.title} (${opt.type})`}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="bug-description" className="mb-1 block text-xs font-medium text-slate-700">
                        Description
                      </label>
                      <textarea
                        id="bug-description"
                        rows={10}
                        maxLength={BUG_DESCRIPTION_MAX_LENGTH}
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        className={`${inputClass} resize-y font-mono text-[11px] leading-relaxed`}
                      />
                    </div>

                    <label
                      className={`flex items-start gap-2 text-xs ${
                        item.testCaseId === null ? 'cursor-not-allowed text-slate-400' : 'text-slate-700'
                      }`}
                    >
                      <input
                        type="checkbox"
                        disabled={item.testCaseId === null}
                        checked={item.testCaseId !== null && linkToTestCase}
                        onChange={(e) => setLinkToTestCase(e.target.checked)}
                        className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <span>
                        Also link bug to test case ({item.caseKeySnapshot})
                        {item.testCaseId === null && (
                          <span className="block text-[11px] text-slate-400">
                            The source test case no longer exists in the repository.
                          </span>
                        )}
                      </span>
                    </label>
                  </div>
                )}
              </section>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50/70 px-5 py-3">
              <button
                type="button"
                onClick={onClose}
                disabled={isBusy}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                Cancel
              </button>
              {isCreateOpen && (
                <button
                  type="submit"
                  disabled={isBusy || !title.trim()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isCreating ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Bug className="h-3.5 w-3.5" />
                  )}
                  <span>{isCreating ? 'Creating...' : 'Create & Link Bug'}</span>
                </button>
              )}
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
