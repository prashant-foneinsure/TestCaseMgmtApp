import {
  AlertCircle,
  Check,
  CheckSquare,
  FolderTree,
  Link2,
  Loader2,
  Search,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ApiError } from '../../api/client';
import { getModuleTreeApi } from '../../api/modules';
import { getTestCasesApi } from '../../api/testCases';
import {
  getWorkItemTestCasesApi,
  linkWorkItemTestCasesApi,
} from '../../api/workItems';
import type {
  LinkedTestCaseDto,
  ModuleTreeNodeDto,
  TestCaseSummaryDto,
} from '../../types/api';
import { collectSubtreeIds, flattenModuleTree } from '../../utils/moduleTree';
import { PRIORITY_META } from '../../utils/testCaseBadges';

interface TestCaseLinkPickerModalProps {
  projectId: number;
  workItem: { id: number; workItemKey: string; title: string };
  initialLinkedIds?: Set<number>;
  onClose: () => void;
  onLinked: (updated: LinkedTestCaseDto[]) => void;
}

/**
 * Reusable modal allowing users to filter by module or search test cases and link them to a work item.
 */
export function TestCaseLinkPickerModal({
  projectId,
  workItem,
  initialLinkedIds,
  onClose,
  onLinked,
}: TestCaseLinkPickerModalProps) {
  const [modules, setModules] = useState<ModuleTreeNodeDto[]>([]);
  const [allCases, setAllCases] = useState<TestCaseSummaryDto[]>([]);
  const [alreadyLinkedIds, setAlreadyLinkedIds] = useState<Set<number>>(
    () => new Set(initialLinkedIds ?? []),
  );
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());

  const [selectedModuleId, setSelectedModuleId] = useState<string>('');
  const [search, setSearch] = useState('');

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setLoadError(null);

    const linkedPromise =
      initialLinkedIds !== undefined
        ? Promise.resolve<LinkedTestCaseDto[] | null>(null)
        : getWorkItemTestCasesApi(workItem.id, controller.signal);

    Promise.all([
      getModuleTreeApi(projectId),
      getTestCasesApi(projectId, {}, controller.signal),
      linkedPromise,
    ])
      .then(([moduleTree, cases, linked]) => {
        if (controller.signal.aborted) return;
        setModules(moduleTree);
        setAllCases(cases);
        if (linked) {
          setAlreadyLinkedIds(new Set(linked.map((item) => item.testCaseId)));
        }
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setLoadError(
          err instanceof ApiError ? err.message : 'Unable to load project test cases.',
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => controller.abort();
  }, [projectId, workItem.id, initialLinkedIds]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const flatModules = useMemo(() => flattenModuleTree(modules), [modules]);

  const allowedModuleIds = useMemo(() => {
    if (!selectedModuleId) return null;
    const modId = Number(selectedModuleId);
    const match = flatModules.find((entry) => entry.node.id === modId);
    if (!match) return new Set([modId]);
    return collectSubtreeIds(match.node);
  }, [selectedModuleId, flatModules]);

  const filteredCases = useMemo(() => {
    const term = search.trim().toLowerCase();
    return allCases.filter((tc) => {
      if (allowedModuleIds && !allowedModuleIds.has(tc.moduleId)) {
        return false;
      }
      if (!term) return true;
      return (
        tc.caseKey.toLowerCase().includes(term) ||
        tc.title.toLowerCase().includes(term) ||
        tc.modulePath.toLowerCase().includes(term)
      );
    });
  }, [allCases, allowedModuleIds, search]);

  const selectableFilteredCases = useMemo(
    () => filteredCases.filter((tc) => !alreadyLinkedIds.has(tc.id)),
    [filteredCases, alreadyLinkedIds],
  );

  function toggleCase(testCaseId: number) {
    if (alreadyLinkedIds.has(testCaseId)) return;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(testCaseId)) {
        next.delete(testCaseId);
      } else {
        next.add(testCaseId);
      }
      return next;
    });
  }

  function selectAllVisible() {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const tc of selectableFilteredCases) {
        next.add(tc.id);
      }
      return next;
    });
  }

  function clearSelection() {
    setSelectedIds(new Set());
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (selectedIds.size === 0 || isSubmitting) return;

    setSubmitError(null);
    setIsSubmitting(true);
    try {
      const updated = await linkWorkItemTestCasesApi(workItem.id, {
        testCaseIds: Array.from(selectedIds),
      });
      onLinked(updated);
    } catch (err) {
      setSubmitError(
        err instanceof ApiError ? err.message : 'Failed to link selected test cases.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="link-test-cases-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Link2 className="h-4 w-4 shrink-0 text-indigo-600" />
              <h2 id="link-test-cases-title" className="text-sm font-semibold text-slate-900">
                Link Test Cases
              </h2>
              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                {workItem.workItemKey}
              </span>
            </div>
            <p className="mt-0.5 truncate text-xs text-slate-500">{workItem.title}</p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {/* Filters */}
          <div className="border-b border-slate-200 bg-slate-50/70 px-5 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-48 flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by key, title, or module..."
                  aria-label="Search test cases to link"
                  className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pr-7 pl-8 text-xs text-slate-900 placeholder:text-slate-400 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    aria-label="Clear search"
                    className="absolute top-1/2 right-2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="relative min-w-48">
                <FolderTree className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <select
                  aria-label="Filter by module"
                  value={selectedModuleId}
                  onChange={(e) => setSelectedModuleId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pr-3 pl-8 text-xs text-slate-700 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                >
                  <option value="">All Modules</option>
                  {flatModules.map(({ node, depth }) => (
                    <option key={node.id} value={String(node.id)}>
                      {`${'— '.repeat(depth)}${node.name}`}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
              <span>
                Showing {filteredCases.length} of {allCases.length} test cases ·{' '}
                <strong className="text-slate-700">{alreadyLinkedIds.size}</strong> already linked
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={selectableFilteredCases.length === 0}
                  onClick={selectAllVisible}
                  className="inline-flex items-center gap-1 font-medium text-indigo-600 hover:text-indigo-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <CheckSquare className="h-3 w-3" />
                  <span>Select visible ({selectableFilteredCases.length})</span>
                </button>
                {selectedIds.size > 0 && (
                  <button
                    type="button"
                    onClick={clearSelection}
                    className="font-medium text-slate-600 hover:text-slate-900"
                  >
                    Clear ({selectedIds.size})
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* List Body */}
          <div className="tcm-scroll min-h-0 flex-1 overflow-y-auto px-5 py-3">
            {submitError && (
              <div
                role="alert"
                className="mb-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{submitError}</span>
              </div>
            )}

            {isLoading ? (
              <div className="flex items-center justify-center py-12 text-xs text-slate-500">
                <Loader2 className="mr-2 h-4 w-4 animate-spin text-indigo-600" />
                <span>Loading test cases...</span>
              </div>
            ) : loadError ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{loadError}</span>
              </div>
            ) : filteredCases.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 py-10 text-center text-xs text-slate-500">
                No test cases match your current search or module filter.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
                {filteredCases.map((tc) => {
                  const isLinked = alreadyLinkedIds.has(tc.id);
                  const isSelected = selectedIds.has(tc.id);
                  const priorityMeta = PRIORITY_META[tc.priority];

                  return (
                    <label
                      key={tc.id}
                      className={`flex items-start gap-3 px-3 py-2.5 text-xs transition-colors ${
                        isLinked
                          ? 'cursor-not-allowed bg-slate-50/80 opacity-75'
                          : isSelected
                            ? 'cursor-pointer bg-indigo-50/60 hover:bg-indigo-50'
                            : 'cursor-pointer hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        disabled={isLinked}
                        checked={isLinked || isSelected}
                        onChange={() => toggleCase(tc.id)}
                        className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 disabled:cursor-not-allowed"
                      />

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                            {tc.caseKey}
                          </span>
                          <span className="font-medium text-slate-900">{tc.title}</span>
                          {isLinked && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700 ring-1 ring-emerald-200">
                              <Check className="h-2.5 w-2.5" />
                              Linked
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                          <span className="truncate">{tc.modulePath}</span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.2 text-[10px] font-medium ${priorityMeta.className}`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${priorityMeta.dotClass}`} />
                            {priorityMeta.label}
                          </span>
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/70 px-5 py-3">
            <span className="text-xs text-slate-500">
              {selectedIds.size === 0
                ? 'Select test cases to link'
                : `${selectedIds.size} ${selectedIds.size === 1 ? 'test case' : 'test cases'} selected`}
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={selectedIds.size === 0 || isSubmitting}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isSubmitting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Link2 className="h-3.5 w-3.5" />
                )}
                <span>
                  {isSubmitting
                    ? 'Linking...'
                    : selectedIds.size > 0
                      ? `Link ${selectedIds.size} ${selectedIds.size === 1 ? 'Test Case' : 'Test Cases'}`
                      : 'Link Test Cases'}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
