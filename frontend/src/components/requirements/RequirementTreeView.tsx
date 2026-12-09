import {
  AlertCircle,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  FileCheck2,
  Link2,
  ListTree,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
} from 'react';
import { ApiError } from '../../api/client';
import { getRequirementsTreeApi } from '../../api/requirements';
import type {
  CoverageStatus,
  ProjectDto,
  RequirementTreeNodeDto,
  WorkItemStatus,
  WorkItemType,
} from '../../types/api';
import {
  COVERAGE_STATUS_META,
  COVERAGE_STATUS_OPTIONS,
} from '../../utils/coverageBadges';
import {
  collectAllRequirementIds,
  filterRequirementTree,
  hasActiveTreeFilters,
} from '../../utils/requirementTree';
import {
  getUserInitials,
  WORK_ITEM_PRIORITY_META,
  WORK_ITEM_STATUS_META,
  WORK_ITEM_STATUS_OPTIONS,
  WORK_ITEM_TYPE_META,
} from '../../utils/workItemBadges';

interface RequirementTreeViewProps {
  project: ProjectDto;
  canEditWorkItems: boolean;
  selectedWorkItemId: number | null;
  refreshNonce: number;
  expandedIds: Set<number>;
  initializedTreeProjectIdRef: MutableRefObject<number>;
  onChangeExpandedIds: (updater: (prev: Set<number>) => Set<number>) => void;
  scrollTopRef: MutableRefObject<{ projectId: number; scrollTop: number }>;
  onOpenWorkItem: (workItemId: number) => void;
  onOpenCreate: (defaultType: WorkItemType, defaultParentId?: number | null) => void;
  onOpenLinkPicker: (item: { id: number; workItemKey: string; title: string }) => void;
}

const REQUIREMENT_TREE_TYPES: WorkItemType[] = ['Epic', 'Requirement', 'Story'];

interface FlatTreeRow {
  node: RequirementTreeNodeDto;
  depth: number;
  hasChildren: boolean;
  isExpanded: boolean;
}

function defaultChildTypeForParent(parentType: WorkItemType): WorkItemType {
  if (parentType === 'Epic') return 'Requirement';
  if (parentType === 'Requirement') return 'Story';
  return 'Task';
}

/**
 * Interactive Epic -> Requirement -> Story hierarchy view with coverage indicators and in-place refreshes.
 */
export function RequirementTreeView({
  project,
  canEditWorkItems,
  selectedWorkItemId,
  refreshNonce,
  expandedIds,
  initializedTreeProjectIdRef,
  onChangeExpandedIds,
  scrollTopRef,
  onOpenWorkItem,
  onOpenCreate,
  onOpenLinkPicker,
}: RequirementTreeViewProps) {
  const [tree, setTree] = useState<RequirementTreeNodeDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [manualRefreshNonce, setManualRefreshNonce] = useState(0);

  const [searchInput, setSearchInput] = useState('');
  const [typeFilter, setTypeFilter] = useState<WorkItemType | ''>('');
  const [statusFilter, setStatusFilter] = useState<WorkItemStatus | ''>('');
  const [coverageFilter, setCoverageFilter] = useState<CoverageStatus | ''>('');

  const hasLoadedOnceRef = useRef(false);
  const prevProjectIdRef = useRef<number>(0);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  // Reset filters and initial-load marker when switching projects
  useEffect(() => {
    if (prevProjectIdRef.current !== project.id) {
      prevProjectIdRef.current = project.id;
      hasLoadedOnceRef.current = false;
      setTree([]);
      setSearchInput('');
      setTypeFilter('');
      setStatusFilter('');
      setCoverageFilter('');
    }
  }, [project.id]);

  // Restore saved scroll position if re-mounted within the same project
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (el && scrollTopRef.current.projectId === project.id && scrollTopRef.current.scrollTop > 0) {
      el.scrollTop = scrollTopRef.current.scrollTop;
    }
  }, [project.id, scrollTopRef]);

  const loadTree = useCallback(
    (signal?: AbortSignal) => {
      if (hasLoadedOnceRef.current) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }
      setLoadError(null);

      return getRequirementsTreeApi(project.id, signal)
        .then((data) => {
          if (signal?.aborted) return;
          setTree(data);
          hasLoadedOnceRef.current = true;

          // Expand root Epics/nodes only on the first load for this project; preserve on refreshes.
          if (initializedTreeProjectIdRef.current !== project.id) {
            initializedTreeProjectIdRef.current = project.id;
            onChangeExpandedIds(() => new Set(data.map((root) => root.id)));
          }
        })
        .catch((err) => {
          if (signal?.aborted) return;
          setLoadError(
            err instanceof ApiError ? err.message : 'Unable to load requirement tree.',
          );
        })
        .finally(() => {
          if (!signal?.aborted) {
            setIsLoading(false);
            setIsRefreshing(false);
          }
        });
    },
    [project.id, initializedTreeProjectIdRef, onChangeExpandedIds],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadTree(controller.signal);
    return () => controller.abort();
  }, [loadTree, refreshNonce, manualRefreshNonce]);

  const filterCriteria = useMemo(
    () => ({
      search: searchInput,
      type: typeFilter,
      status: statusFilter,
      coverageStatus: coverageFilter,
    }),
    [searchInput, typeFilter, statusFilter, coverageFilter],
  );

  const filtersActive = useMemo(() => hasActiveTreeFilters(filterCriteria), [filterCriteria]);

  const { filteredNodes, autoExpandedIds } = useMemo(
    () => filterRequirementTree(tree, filterCriteria),
    [tree, filterCriteria],
  );

  const visibleRows = useMemo(() => {
    const rows: FlatTreeRow[] = [];

    function visit(nodes: RequirementTreeNodeDto[], depth: number) {
      for (const node of nodes) {
        const hasChildren = node.children.length > 0;
        const isExpanded =
          hasChildren && (expandedIds.has(node.id) || autoExpandedIds.has(node.id));
        rows.push({ node, depth, hasChildren, isExpanded });
        if (isExpanded) {
          visit(node.children, depth + 1);
        }
      }
    }

    visit(filteredNodes, 0);
    return rows;
  }, [filteredNodes, expandedIds, autoExpandedIds]);

  const totalNodeCount = useMemo(() => collectAllRequirementIds(tree).length, [tree]);

  function toggleExpand(nodeId: number) {
    onChangeExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(nodeId)) {
        next.delete(nodeId);
      } else {
        next.add(nodeId);
      }
      return next;
    });
  }

  function handleExpandAll() {
    onChangeExpandedIds(() => new Set(collectAllRequirementIds(tree)));
  }

  function handleCollapseAll() {
    onChangeExpandedIds(() => new Set());
  }

  function handleClearFilters() {
    setSearchInput('');
    setTypeFilter('');
    setStatusFilter('');
    setCoverageFilter('');
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-slate-50">
      {/* Header & Toolbar */}
      <div className="border-b border-slate-200 bg-white px-5 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 ring-1 ring-indigo-200/80">
              <ListTree className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-semibold text-slate-900">Requirement Tree</h1>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                  {totalNodeCount} {totalNodeCount === 1 ? 'item' : 'items'}
                </span>
                {isRefreshing && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" />
                )}
              </div>
              <p className="text-xs text-slate-500">
                Epic → Requirement → Story hierarchy with live test execution coverage roll-ups.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExpandAll}
              disabled={tree.length === 0}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-45"
              title="Expand all nodes"
            >
              <ChevronsUpDown className="h-3.5 w-3.5 text-slate-500" />
              <span className="hidden md:inline">Expand All</span>
            </button>

            <button
              type="button"
              onClick={handleCollapseAll}
              disabled={tree.length === 0}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-45"
              title="Collapse all nodes"
            >
              <ChevronsDownUp className="h-3.5 w-3.5 text-slate-500" />
              <span className="hidden md:inline">Collapse All</span>
            </button>

            <button
              type="button"
              onClick={() => setManualRefreshNonce((n) => n + 1)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              title="Refresh requirement tree"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            <button
              type="button"
              disabled={!canEditWorkItems}
              onClick={() => onOpenCreate('Epic', null)}
              title={
                canEditWorkItems
                  ? 'Create a new Epic'
                  : 'Viewers have read-only access'
              }
              className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New Epic</span>
            </button>

            <button
              type="button"
              disabled={!canEditWorkItems}
              onClick={() => onOpenCreate('Requirement', null)}
              title={
                canEditWorkItems
                  ? 'Create a new Requirement'
                  : 'Viewers have read-only access'
              }
              className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New Requirement</span>
            </button>
          </div>
        </div>

        {/* Search & Filters */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <div className="relative min-w-52 flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={`Search ${project.code}-1, title, or assignee...`}
              aria-label="Search requirements tree"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-7 pl-8 text-xs text-slate-900 placeholder:text-slate-400 outline-none focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-100"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                aria-label="Clear search"
                className="absolute top-1/2 right-2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <select
            aria-label="Filter by type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as WorkItemType | '')}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          >
            <option value="">All Types</option>
            {REQUIREMENT_TREE_TYPES.map((t) => (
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
            aria-label="Filter by coverage status"
            value={coverageFilter}
            onChange={(e) => setCoverageFilter(e.target.value as CoverageStatus | '')}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          >
            <option value="">All Coverage</option>
            {COVERAGE_STATUS_OPTIONS.map((c) => (
              <option key={c} value={c}>
                {COVERAGE_STATUS_META[c].label}
              </option>
            ))}
          </select>

          {filtersActive && (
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

      {/* Tree Body */}
      <div
        ref={scrollContainerRef}
        onScroll={(e) => {
          scrollTopRef.current = {
            projectId: project.id,
            scrollTop: e.currentTarget.scrollTop,
          };
        }}
        className="tcm-scroll flex-1 overflow-y-auto p-5"
      >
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
            <span>Loading requirement tree...</span>
          </div>
        ) : visibleRows.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <ListTree className="h-5 w-5" />
            </div>
            <p className="text-sm font-medium text-slate-900">
              {filtersActive ? 'No matching requirements' : 'No requirements or epics yet'}
            </p>
            <p className="mt-1 max-w-md text-xs text-slate-500">
              {filtersActive
                ? 'Try adjusting or clearing your search and coverage filters.'
                : `Start structuring ${project.code} with Epics, Requirements, and Stories.`}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {filtersActive && (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Clear filters
                </button>
              )}
              {canEditWorkItems && (
                <>
                  <button
                    type="button"
                    onClick={() => onOpenCreate('Epic', null)}
                    className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-3.5 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>New Epic</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenCreate('Requirement', null)}
                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-indigo-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>New Requirement</span>
                  </button>
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                    <th className="min-w-[340px] px-3 py-2.5">Hierarchy &amp; Title</th>
                    <th className="w-28 px-2 py-2.5">Status</th>
                    <th className="w-24 px-2 py-2.5">Priority</th>
                    <th className="w-36 px-2 py-2.5">Assignee</th>
                    <th className="w-56 px-2 py-2.5">Test Coverage</th>
                    {canEditWorkItems && (
                      <th className="w-40 px-3 py-2.5 text-right">Actions</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleRows.map(({ node, depth, hasChildren, isExpanded }) => {
                    const typeMeta = WORK_ITEM_TYPE_META[node.type];
                    const TypeIcon = typeMeta.icon;
                    const statusMeta = WORK_ITEM_STATUS_META[node.status];
                    const priorityMeta = WORK_ITEM_PRIORITY_META[node.priority];
                    const coverageMeta = COVERAGE_STATUS_META[node.coverageStatus];
                    const CoverageIcon = coverageMeta.icon;
                    const isSelected = selectedWorkItemId === node.id;

                    return (
                      <tr
                        key={node.id}
                        onClick={() => onOpenWorkItem(node.id)}
                        className={`group cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-indigo-50/70 hover:bg-indigo-50'
                            : node.type === 'Epic'
                              ? 'bg-slate-50/40 hover:bg-slate-100/70'
                              : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="px-3 py-2">
                          <div
                            className="flex items-center gap-1.5"
                            style={{ paddingLeft: `${depth * 20}px` }}
                          >
                            {hasChildren ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleExpand(node.id);
                                }}
                                aria-label={
                                  isExpanded
                                    ? `Collapse ${node.workItemKey}`
                                    : `Expand ${node.workItemKey}`
                                }
                                className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                              >
                                {isExpanded ? (
                                  <ChevronDown className="h-3.5 w-3.5" />
                                ) : (
                                  <ChevronRight className="h-3.5 w-3.5" />
                                )}
                              </button>
                            ) : (
                              <span className="inline-block h-5 w-5 shrink-0" />
                            )}

                            <span
                              className={`inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium ${typeMeta.badgeClass}`}
                            >
                              <TypeIcon className={`h-3 w-3 ${typeMeta.iconClass}`} />
                              <span>{typeMeta.label}</span>
                            </span>

                            <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                              {node.workItemKey}
                            </span>

                            <span
                              className={`truncate group-hover:text-indigo-700 ${
                                node.type === 'Epic'
                                  ? 'font-semibold text-slate-900'
                                  : 'font-medium text-slate-800'
                              }`}
                            >
                              {node.title}
                            </span>

                            {node.hasAcceptanceCriteria && (
                              <span
                                className="inline-flex shrink-0 items-center gap-0.5 rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700 ring-1 ring-indigo-200/70"
                                title="Acceptance criteria defined"
                              >
                                <FileCheck2 className="h-3 w-3" />
                                <span>AC</span>
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="px-2 py-2 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${statusMeta.badgeClass}`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`} />
                            {statusMeta.label}
                          </span>
                        </td>

                        <td className="px-2 py-2 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${priorityMeta.badgeClass}`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${priorityMeta.dotClass}`} />
                            {priorityMeta.label}
                          </span>
                        </td>

                        <td className="px-2 py-2 whitespace-nowrap">
                          {node.assigneeName ? (
                            <div className="flex items-center gap-1.5">
                              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-[10px] font-semibold text-indigo-700">
                                {getUserInitials(node.assigneeName)}
                              </span>
                              <span className="max-w-24 truncate text-slate-700">
                                {node.assigneeName}
                              </span>
                            </div>
                          ) : (
                            <span className="text-slate-400">Unassigned</span>
                          )}
                        </td>

                        <td className="px-2 py-2 whitespace-nowrap">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${coverageMeta.badgeClass}`}
                              title={`${node.passedCount} Passed, ${node.failedCount} Failed, ${node.blockedCount} Blocked, ${node.skippedCount} Skipped, ${node.untestedCount} Untested`}
                            >
                              <CoverageIcon className="h-3 w-3" />
                              <span>{coverageMeta.label}</span>
                            </span>

                            <span
                              className="inline-flex items-center gap-0.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700"
                              title={
                                node.type === 'Epic'
                                  ? `${node.linkedTestCaseCount} distinct test cases rolled up across child items`
                                  : `${node.linkedTestCaseCount} linked test ${node.linkedTestCaseCount === 1 ? 'case' : 'cases'}`
                              }
                            >
                              <Link2 className="h-3 w-3 text-slate-400" />
                              <span>{node.linkedTestCaseCount}</span>
                            </span>

                            {node.linkedTestCaseCount > 0 && (
                              <span className="text-[10px] text-slate-500">
                                {[
                                  node.passedCount > 0 ? `${node.passedCount}P` : null,
                                  node.failedCount > 0 ? `${node.failedCount}F` : null,
                                  node.blockedCount > 0 ? `${node.blockedCount}B` : null,
                                  node.skippedCount > 0 ? `${node.skippedCount}S` : null,
                                  node.untestedCount > 0 ? `${node.untestedCount}U` : null,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </span>
                            )}
                          </div>
                        </td>

                        {canEditWorkItems && (
                          <td
                            className="px-3 py-2 text-right whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenCreate(defaultChildTypeForParent(node.type), node.id)
                                }
                                title={`Add child item under ${node.workItemKey}`}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700"
                              >
                                <Plus className="h-3 w-3" />
                                <span>Add Child</span>
                              </button>

                              {node.type !== 'Epic' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOpenLinkPicker({
                                      id: node.id,
                                      workItemKey: node.workItemKey,
                                      title: node.title,
                                    })
                                  }
                                  title={`Link test cases to ${node.workItemKey}`}
                                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700"
                                >
                                  <Link2 className="h-3 w-3" />
                                  <span>Link Tests</span>
                                </button>
                              )}
                            </div>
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
