import {
  AlertCircle,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError } from '../../api/client';
import { getRequirementsCoverageApi } from '../../api/requirements';
import type {
  CoverageStatus,
  ProjectDto,
  RequirementsCoverageResponseDto,
  WorkItemPriority,
  WorkItemStatus,
  WorkItemSummaryDto,
  WorkItemType,
} from '../../types/api';
import {
  COVERAGE_STATUS_META,
  COVERAGE_STATUS_OPTIONS,
  LINKED_TEST_RUN_STATUS_META,
} from '../../utils/coverageBadges';
import {
  WORK_ITEM_PRIORITY_META,
  WORK_ITEM_PRIORITY_OPTIONS,
  WORK_ITEM_STATUS_META,
  WORK_ITEM_STATUS_OPTIONS,
  WORK_ITEM_TYPE_META,
} from '../../utils/workItemBadges';

interface RequirementsCoverageViewProps {
  project: ProjectDto;
  epics: WorkItemSummaryDto[];
  canEditWorkItems: boolean;
  selectedWorkItemId: number | null;
  refreshNonce: number;
  onOpenWorkItem: (workItemId: number) => void;
  onOpenLinkPicker: (item: {
    id: number;
    workItemKey: string;
    title: string;
    linkedIds: Set<number>;
  }) => void;
}

const COVERAGE_TYPES: WorkItemType[] = ['Requirement', 'Story'];

/**
 * Traceability and coverage dashboard powered by GET /api/projects/{projectId}/requirements/coverage.
 */
export function RequirementsCoverageView({
  project,
  epics,
  canEditWorkItems,
  selectedWorkItemId,
  refreshNonce,
  onOpenWorkItem,
  onOpenLinkPicker,
}: RequirementsCoverageViewProps) {
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<WorkItemType | ''>('');
  const [statusFilter, setStatusFilter] = useState<WorkItemStatus | ''>('');
  const [priorityFilter, setPriorityFilter] = useState<WorkItemPriority | ''>('');
  const [coverageFilter, setCoverageFilter] = useState<CoverageStatus | ''>('');
  const [epicFilter, setEpicFilter] = useState<string>('');

  const [data, setData] = useState<RequirementsCoverageResponseDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [manualRefreshNonce, setManualRefreshNonce] = useState(0);

  const hasLoadedOnceRef = useRef(false);
  const prevProjectIdRef = useRef(project.id);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (prevProjectIdRef.current !== project.id) {
      prevProjectIdRef.current = project.id;
      hasLoadedOnceRef.current = false;
      setData(null);
      setSearchInput('');
      setDebouncedSearch('');
      setTypeFilter('');
      setStatusFilter('');
      setPriorityFilter('');
      setCoverageFilter('');
      setEpicFilter('');
    }
  }, [project.id]);

  const fetchCoverage = useCallback(
    (signal?: AbortSignal) => {
      const parsedEpic = epicFilter ? Number(epicFilter) : null;
      return getRequirementsCoverageApi(
        project.id,
        {
          search: debouncedSearch,
          type: typeFilter,
          status: statusFilter,
          priority: priorityFilter,
          coverageStatus: coverageFilter,
          epicId: parsedEpic !== null && Number.isFinite(parsedEpic) ? parsedEpic : null,
        },
        signal,
      );
    },
    [
      project.id,
      debouncedSearch,
      typeFilter,
      statusFilter,
      priorityFilter,
      coverageFilter,
      epicFilter,
    ],
  );

  useEffect(() => {
    const controller = new AbortController();
    if (hasLoadedOnceRef.current) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }
    setLoadError(null);

    fetchCoverage(controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        setData(res);
        hasLoadedOnceRef.current = true;
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setLoadError(
          err instanceof ApiError ? err.message : 'Unable to load requirements coverage.',
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
          setIsRefreshing(false);
        }
      });

    return () => controller.abort();
  }, [fetchCoverage, refreshNonce, manualRefreshNonce]);

  const hasActiveFilters = useMemo(
    () =>
      searchInput.trim().length > 0 ||
      typeFilter !== '' ||
      statusFilter !== '' ||
      priorityFilter !== '' ||
      coverageFilter !== '' ||
      epicFilter !== '',
    [searchInput, typeFilter, statusFilter, priorityFilter, coverageFilter, epicFilter],
  );

  function handleClearFilters() {
    setSearchInput('');
    setDebouncedSearch('');
    setTypeFilter('');
    setStatusFilter('');
    setPriorityFilter('');
    setCoverageFilter('');
    setEpicFilter('');
  }

  function toggleStatusCardFilter(target: CoverageStatus) {
    setCoverageFilter((prev) => (prev === target ? '' : target));
  }

  const summary = data?.summary ?? {
    totalRequirements: 0,
    coveredCount: 0,
    uncoveredCount: 0,
    coveragePercent: 0,
    passingCount: 0,
    failingCount: 0,
    blockedCount: 0,
    partialCount: 0,
  };
  const items = data?.items ?? [];

  return (
    <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-sand-150">
      {/* Header & Filter Bar */}
      <div className="border-b border-sand-300 bg-white px-5 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sage-50 text-sage-600 ring-1 ring-sage-200/80">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-semibold text-sand-900">
                  Requirements Coverage
                </h1>
                <span className="rounded-full bg-sand-200 px-2 py-0.5 text-[11px] font-medium text-sand-700">
                  {items.length} {items.length === 1 ? 'item' : 'items'}
                </span>
                {isRefreshing && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-sage-600" />
                )}
              </div>
              <p className="text-xs text-sand-700">
                Traceability matrix linking {project.code} Requirements &amp; Stories to latest
                test execution outcomes.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setManualRefreshNonce((n) => n + 1)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sand-300 bg-white px-3 py-1.5 text-xs font-medium text-sand-800 hover:bg-sand-150"
            title="Refresh coverage matrix"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <div className="relative min-w-52 flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-sand-600" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={`Search ${project.code}-2 or title...`}
              aria-label="Search requirements coverage"
              className="w-full rounded-lg border border-sand-300 bg-sand-150 py-1.5 pr-7 pl-8 text-xs text-sand-900 placeholder:text-sand-600 outline-none focus:border-sage-500 focus:bg-white focus:ring-2 focus:ring-sage-100"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                aria-label="Clear search"
                className="absolute top-1/2 right-2 -translate-y-1/2 text-sand-600 hover:text-sand-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <select
            aria-label="Filter by type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as WorkItemType | '')}
            className="rounded-lg border border-sand-300 bg-white px-2.5 py-1.5 text-xs text-sand-800 outline-none focus:border-sage-500 focus:ring-2 focus:ring-sage-100"
          >
            <option value="">All Types</option>
            {COVERAGE_TYPES.map((t) => (
              <option key={t} value={t}>
                {WORK_ITEM_TYPE_META[t].label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as WorkItemStatus | '')}
            className="rounded-lg border border-sand-300 bg-white px-2.5 py-1.5 text-xs text-sand-800 outline-none focus:border-sage-500 focus:ring-2 focus:ring-sage-100"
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
            className="rounded-lg border border-sand-300 bg-white px-2.5 py-1.5 text-xs text-sand-800 outline-none focus:border-sage-500 focus:ring-2 focus:ring-sage-100"
          >
            <option value="">All Priorities</option>
            {WORK_ITEM_PRIORITY_OPTIONS.map((p) => (
              <option key={p} value={p}>
                {WORK_ITEM_PRIORITY_META[p].label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by coverage status"
            value={coverageFilter}
            onChange={(e) => setCoverageFilter(e.target.value as CoverageStatus | '')}
            className="rounded-lg border border-sand-300 bg-white px-2.5 py-1.5 text-xs text-sand-800 outline-none focus:border-sage-500 focus:ring-2 focus:ring-sage-100"
          >
            <option value="">All Coverage</option>
            {COVERAGE_STATUS_OPTIONS.map((c) => (
              <option key={c} value={c}>
                {COVERAGE_STATUS_META[c].label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by Epic"
            value={epicFilter}
            onChange={(e) => setEpicFilter(e.target.value)}
            className="max-w-52 rounded-lg border border-sand-300 bg-white px-2.5 py-1.5 text-xs text-sand-800 outline-none focus:border-sage-500 focus:ring-2 focus:ring-sage-100"
          >
            <option value="">All Epics</option>
            {epics.map((epic) => (
              <option key={epic.id} value={String(epic.id)}>
                {`${epic.workItemKey} â€” ${epic.title}`}
              </option>
            ))}
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="inline-flex items-center gap-1 rounded-lg border border-sand-300 bg-sand-150 px-2.5 py-1.5 text-xs font-medium text-sand-700 hover:bg-sand-200 hover:text-sand-900"
            >
              <X className="h-3.5 w-3.5" />
              <span>Clear filters</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Content */}
      <div className="tcm-scroll flex-1 space-y-4 overflow-y-auto p-5">
        {loadError && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{loadError}</span>
          </div>
        )}

        {/* KPI Cards */}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <div className="rounded-xl border border-sand-300/90 bg-white p-3.5 shadow-xs">
            <div className="text-[11px] font-semibold tracking-wide text-sand-700 uppercase">Total Requirements</div>
            <div className="mt-1.5 text-xl font-bold tracking-tight text-sand-900 tabular-nums">
              {summary.totalRequirements}
            </div>
            <div className="mt-0.5 text-[11px] text-sand-600">Requirements &amp; Stories</div>
          </div>

          <div className="rounded-xl border border-sand-300/90 bg-white p-3.5 shadow-xs">
            <div className="text-[11px] font-semibold tracking-wide text-sand-700 uppercase">Coverage %</div>
            <div className="mt-1.5 text-xl font-bold tracking-tight text-sage-700 tabular-nums">
              {summary.coveragePercent}%
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-sand-200">
              <div
                className="h-full rounded-full bg-sage-600 transition-[width]"
                style={{ width: `${Math.min(100, Math.max(0, summary.coveragePercent))}%` }}
              />
            </div>
            <div className="mt-1 text-[10px] text-sand-700">
              {summary.coveredCount} covered Â· {summary.uncoveredCount} uncovered
            </div>
          </div>

          {(
            [
              { key: 'Passing', count: summary.passingCount, label: 'Passing', hint: 'All linked pass' },
              { key: 'Failing', count: summary.failingCount, label: 'Failing', hint: 'Has failed test' },
              { key: 'Blocked', count: summary.blockedCount, label: 'Blocked', hint: 'Has blocked test' },
              { key: 'Partial', count: summary.partialCount, label: 'Partial', hint: 'Has untested/skipped' },
            ] as const
          ).map((card) => {
            const meta = COVERAGE_STATUS_META[card.key];
            const isActive = coverageFilter === card.key;
            return (
              <button
                key={card.key}
                type="button"
                onClick={() => toggleStatusCardFilter(card.key)}
                className={`rounded-xl border bg-white p-3.5 text-left shadow-xs transition-all hover:border-sage-300 hover:shadow-sm ${
                  isActive ? 'border-sage-500 ring-2 ring-sage-500/20' : 'border-sand-300/90'
                }`}
                title={`Click to filter by ${card.label}`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold tracking-wide text-sand-700 uppercase">{card.label}</span>
                  <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
                </div>
                <div className={`mt-1.5 text-xl font-bold tracking-tight tabular-nums ${meta.cardAccentClass}`}>
                  {card.count}
                </div>
                <div className="mt-0.5 text-[11px] text-sand-600">{card.hint}</div>
              </button>
            );
          })}
        </div>

        {/* Traceability Table */}
        {isLoading ? (
          <div className="flex items-center justify-center rounded-xl border border-sand-300 bg-white py-16 text-xs text-sand-700">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-sage-600" />
            <span>Loading traceability matrix...</span>
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-sand-350 bg-white px-6 py-16 text-center">
            <ShieldCheck className="mb-2 h-7 w-7 text-sand-500" />
            <p className="text-sm font-medium text-sand-900">
              {hasActiveFilters
                ? 'No matching requirements in coverage matrix'
                : 'No Requirements or Stories yet'}
            </p>
            <p className="mt-1 max-w-md text-xs text-sand-700">
              {hasActiveFilters
                ? 'Try clearing or adjusting your filter criteria.'
                : 'Create Requirements or Stories in the Requirement Tree to measure test coverage.'}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="mt-4 rounded-lg border border-sand-300 bg-white px-3.5 py-1.5 text-xs font-medium text-sand-800 hover:bg-sand-150"
              >
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-sand-300 bg-white shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-sand-300/80 bg-sand-150/80 text-[11px] font-semibold tracking-wider text-sand-700 uppercase">
                    <th className="min-w-[260px] px-3 py-2.5">Requirement / Story</th>
                    <th className="w-44 px-2 py-2.5">Epic</th>
                    <th className="w-40 px-2 py-2.5">Coverage</th>
                    <th className="min-w-[260px] px-2 py-2.5">Linked Test Cases</th>
                    {canEditWorkItems && (
                      <th className="w-28 px-3 py-2.5 text-right">Actions</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-sand-200">
                  {items.map((item) => {
                    const typeMeta = WORK_ITEM_TYPE_META[item.type];
                    const TypeIcon = typeMeta.icon;
                    const statusMeta = WORK_ITEM_STATUS_META[item.status];
                    const priorityMeta = WORK_ITEM_PRIORITY_META[item.priority];
                    const coverageMeta = COVERAGE_STATUS_META[item.coverageStatus];
                    const CoverageIcon = coverageMeta.icon;
                    const isSelected = selectedWorkItemId === item.id;

                    return (
                      <tr
                        key={item.id}
                        onClick={() => onOpenWorkItem(item.id)}
                        className={`group cursor-pointer transition-colors ${
                          isSelected ? 'bg-sage-50/70 hover:bg-sage-50' : 'hover:bg-sand-150'
                        }`}
                      >
                        <td className="px-3 py-2.5 align-top">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium ${typeMeta.badgeClass}`}
                            >
                              <TypeIcon className={`h-3 w-3 ${typeMeta.iconClass}`} />
                              <span>{typeMeta.label}</span>
                            </span>
                            <span className="rounded bg-sand-200 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-sand-800">
                              {item.workItemKey}
                            </span>
                            <span className="font-medium text-sand-900 group-hover:text-sage-700">
                              {item.title}
                            </span>
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px]">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.2 font-medium ${statusMeta.badgeClass}`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`}
                              />
                              {statusMeta.label}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.2 font-medium ${priorityMeta.badgeClass}`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${priorityMeta.dotClass}`}
                              />
                              {priorityMeta.label}
                            </span>
                          </div>
                        </td>

                        <td className="px-2 py-2.5 align-top">
                          {item.epic ? (
                            <div
                              className="inline-flex max-w-40 items-center gap-1 rounded-md bg-violet-50 px-2 py-0.5 text-[11px] font-medium text-violet-700 ring-1 ring-violet-200/80"
                              title={`${item.epic.workItemKey}: ${item.epic.title}`}
                            >
                              <span className="shrink-0 font-mono text-[10px] font-semibold">
                                {item.epic.workItemKey}
                              </span>
                              <span className="truncate">{item.epic.title}</span>
                            </div>
                          ) : (
                            <span className="text-sand-600">â€”</span>
                          )}
                        </td>

                        <td className="px-2 py-2.5 align-top whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${coverageMeta.badgeClass}`}
                          >
                            <CoverageIcon className="h-3 w-3" />
                            <span>{coverageMeta.label}</span>
                          </span>
                          <div className="mt-1 text-[10px] text-sand-700">
                            {item.linkedTestCaseCount === 0
                              ? '0 linked tests'
                              : `${item.passedCount}/${item.linkedTestCaseCount} passed`}
                          </div>
                        </td>

                        <td className="px-2 py-2.5 align-top">
                          {item.linkedTestCases.length === 0 ? (
                            <span className="text-[11px] text-sand-600 italic">
                              No linked test cases
                            </span>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {item.linkedTestCases.map((tc) => {
                                const chipMeta = LINKED_TEST_RUN_STATUS_META[tc.latestRunStatus];
                                return (
                                  <span
                                    key={tc.testCaseId}
                                    title={`${tc.caseKey}: ${tc.title} â€” Latest: ${chipMeta.label}`}
                                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[11px] font-medium ${chipMeta.chipClass}`}
                                  >
                                    <span
                                      className={`h-1.5 w-1.5 rounded-full ${chipMeta.dotClass}`}
                                    />
                                    <span>{tc.caseKey}</span>
                                  </span>
                                );
                              })}
                            </div>
                          )}
                        </td>

                        {canEditWorkItems && (
                          <td
                            className="px-3 py-2.5 text-right align-top whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                onOpenLinkPicker({
                                  id: item.id,
                                  workItemKey: item.workItemKey,
                                  title: item.title,
                                  linkedIds: new Set(
                                    item.linkedTestCases.map((c) => c.testCaseId),
                                  ),
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-md border border-sand-300 bg-white px-2.5 py-1 text-[11px] font-medium text-sand-800 hover:border-sage-200 hover:bg-sage-50 hover:text-sage-700"
                              title={`Link test cases to ${item.workItemKey}`}
                            >
                              <Plus className="h-3 w-3" />
                              <Link2 className="h-3 w-3" />
                              <span>Link Tests</span>
                            </button>
                          </td>
                        )}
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
