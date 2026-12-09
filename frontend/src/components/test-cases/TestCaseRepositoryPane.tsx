import {
  AlertCircle,
  ArrowRightLeft,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderTree,
  Layers,
  ListChecks,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { ApiError } from '../../api/client';
import {
  cloneTestCaseApi,
  createTestCaseApi,
  exportTestCasesApi,
  getTestCasesApi,
  type SpreadsheetFormat,
} from '../../api/testCases';
import type {
  AutomationStatus,
  ModuleTreeNodeDto,
  ProjectDto,
  TestCaseDetailDto,
  TestCasePriority,
  TestCaseSummaryDto,
  TestCaseType,
} from '../../types/api';
import { flattenModuleTree } from '../../utils/moduleTree';
import {
  AUTOMATION_META,
  AUTOMATION_OPTIONS,
  PRIORITY_META,
  PRIORITY_OPTIONS,
  TYPE_OPTIONS,
} from '../../utils/testCaseBadges';
import { BulkMoveTestCasesModal } from './BulkMoveTestCasesModal';
import { DeleteTestCaseModal } from './DeleteTestCaseModal';
import { PasteFromAiModal } from './PasteFromAiModal';
import { SpreadsheetImportModal } from './SpreadsheetImportModal';
import { TestCaseDrawer, type TestCaseDrawerMode } from './TestCaseDrawer';

interface TestCaseRepositoryPaneProps {
  project: ProjectDto;
  tree: ModuleTreeNodeDto[];
  treeVersion: number;
  breadcrumb: ModuleTreeNodeDto[];
  selectedModule: ModuleTreeNodeDto | null;
  canManageModules: boolean;
  canEditTestCases: boolean;
  canDeleteTestCases: boolean;
  onSelectModule: (id: number | null) => void;
  onRefreshTree: () => void;
  onShowToast: (message: string) => void;
}

interface ModuleCaseGroup {
  moduleId: number;
  moduleName: string;
  modulePath: string;
  cases: TestCaseSummaryDto[];
}

export function TestCaseRepositoryPane({
  project,
  tree,
  treeVersion,
  breadcrumb,
  selectedModule,
  canManageModules,
  canEditTestCases,
  canDeleteTestCases,
  onSelectModule,
  onRefreshTree,
  onShowToast,
}: TestCaseRepositoryPaneProps) {
  const flatModules = useMemo(() => flattenModuleTree(tree), [tree]);
  const selectedModuleId = selectedModule?.id ?? null;

  // View & Filter state
  const [includeDescendants, setIncludeDescendants] = useState(true);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<TestCasePriority | ''>('');
  const [typeFilter, setTypeFilter] = useState<TestCaseType | ''>('');
  const [automationFilter, setAutomationFilter] = useState<AutomationStatus | ''>('');
  const [tagFilter, setTagFilter] = useState('');

  // List & Available Tags state
  const [cases, setCases] = useState<TestCaseSummaryDto[]>([]);
  const [availableTags, setAvailableTags] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshNonce, setRefreshNonce] = useState(0);

  // Quick-add state
  const [quickTitle, setQuickTitle] = useState('');
  const [isQuickAdding, setIsQuickAdding] = useState(false);
  const [quickAddError, setQuickAddError] = useState<string | null>(null);

  // Selection & Collapsible groups
  const [selectedCaseIds, setSelectedCaseIds] = useState<Set<number>>(new Set());
  const [collapsedGroupIds, setCollapsedGroupIds] = useState<Set<number>>(new Set());

  // Drawer & Modals state
  const [drawerMode, setDrawerMode] = useState<TestCaseDrawerMode | null>(null);
  const [isBulkMoveOpen, setIsBulkMoveOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{
    id: number;
    caseKey: string;
    title: string;
  } | null>(null);
  const [cloningId, setCloningId] = useState<number | null>(null);

  // Slice 4b: Export / Import / Paste from AI state
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isAiModalOpen, setIsAiModalOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Debounce search input
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Reset filters & selection when switching projects
  useEffect(() => {
    setSearchInput('');
    setDebouncedSearch('');
    setPriorityFilter('');
    setTypeFilter('');
    setAutomationFilter('');
    setTagFilter('');
    setSelectedCaseIds(new Set());
    setCollapsedGroupIds(new Set());
    setDrawerMode(null);
    setQuickTitle('');
    setQuickAddError(null);
  }, [project.id]);

  // Clear selection when module or view mode changes
  useEffect(() => {
    setSelectedCaseIds(new Set());
    setQuickAddError(null);
  }, [selectedModuleId, includeDescendants]);

  // Keep project-wide tag options fresh so tag dropdown stays populated while filtering
  useEffect(() => {
    const controller = new AbortController();
    getTestCasesApi(project.id, { includeDescendants: true }, controller.signal)
      .then((allProjectCases) => {
        if (controller.signal.aborted) return;
        const unique = new Set<string>();
        for (const tc of allProjectCases) {
          for (const tag of tc.tags) {
            unique.add(tag);
          }
        }
        setAvailableTags(Array.from(unique).sort((a, b) => a.localeCompare(b)));
      })
      .catch(() => {
        // Non-fatal: tag list falls back to whatever is in the current view
      });

    return () => controller.abort();
  }, [project.id, treeVersion, refreshNonce]);

  // Load test cases for active module + filters
  useEffect(() => {
    if (selectedModuleId === null && !includeDescendants) {
      setCases([]);
      setIsLoading(false);
      setLoadError(null);
      return;
    }

    const controller = new AbortController();
    setIsLoading(true);
    setLoadError(null);

    getTestCasesApi(
      project.id,
      {
        moduleId: selectedModuleId,
        includeDescendants,
        search: debouncedSearch,
        priority: priorityFilter,
        type: typeFilter,
        automationStatus: automationFilter,
        tag: tagFilter,
      },
      controller.signal,
    )
      .then((data) => {
        if (controller.signal.aborted) return;
        setCases(data);
        setSelectedCaseIds((prev) => {
          if (prev.size === 0) return prev;
          const visibleIds = new Set(data.map((tc) => tc.id));
          const pruned = new Set<number>();
          for (const id of prev) {
            if (visibleIds.has(id)) {
              pruned.add(id);
            }
          }
          return pruned;
        });
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError) {
          setLoadError(err.message);
        } else {
          setLoadError('Unable to load test cases.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => controller.abort();
  }, [
    project.id,
    selectedModuleId,
    includeDescendants,
    debouncedSearch,
    priorityFilter,
    typeFilter,
    automationFilter,
    tagFilter,
    treeVersion,
    refreshNonce,
  ]);

  const hasActiveFilters =
    searchInput.trim().length > 0 ||
    priorityFilter !== '' ||
    typeFilter !== '' ||
    automationFilter !== '' ||
    tagFilter !== '';

  function handleClearFilters() {
    setSearchInput('');
    setDebouncedSearch('');
    setPriorityFilter('');
    setTypeFilter('');
    setAutomationFilter('');
    setTagFilter('');
  }

  const triggerReload = useCallback(
    (refreshTreeCounts: boolean) => {
      setRefreshNonce((n) => n + 1);
      if (refreshTreeCounts) {
        onRefreshTree();
      }
    },
    [onRefreshTree],
  );

  // Build ordered module groups for Nested View
  const groupedCases = useMemo<ModuleCaseGroup[]>(() => {
    if (!includeDescendants) return [];

    const moduleOrder = new Map<number, number>();
    flatModules.forEach(({ node }, index) => {
      moduleOrder.set(node.id, index);
    });

    const groupsMap = new Map<number, ModuleCaseGroup>();
    for (const tc of cases) {
      let group = groupsMap.get(tc.moduleId);
      if (!group) {
        group = {
          moduleId: tc.moduleId,
          moduleName: tc.moduleName,
          modulePath: tc.modulePath || tc.moduleName,
          cases: [],
        };
        groupsMap.set(tc.moduleId, group);
      }
      group.cases.push(tc);
    }

    return Array.from(groupsMap.values()).sort((a, b) => {
      const orderA = moduleOrder.get(a.moduleId) ?? Number.MAX_SAFE_INTEGER;
      const orderB = moduleOrder.get(b.moduleId) ?? Number.MAX_SAFE_INTEGER;
      if (orderA !== orderB) return orderA - orderB;
      return a.modulePath.localeCompare(b.modulePath);
    });
  }, [cases, flatModules, includeDescendants]);

  const allVisibleSelected =
    cases.length > 0 && cases.every((tc) => selectedCaseIds.has(tc.id));

  function toggleSelectAllVisible() {
    if (allVisibleSelected) {
      setSelectedCaseIds(new Set());
    } else {
      setSelectedCaseIds(new Set(cases.map((tc) => tc.id)));
    }
  }

  function toggleSelectGroup(groupCases: TestCaseSummaryDto[]) {
    const groupAllSelected =
      groupCases.length > 0 && groupCases.every((tc) => selectedCaseIds.has(tc.id));
    setSelectedCaseIds((prev) => {
      const next = new Set(prev);
      for (const tc of groupCases) {
        if (groupAllSelected) {
          next.delete(tc.id);
        } else {
          next.add(tc.id);
        }
      }
      return next;
    });
  }

  function toggleSelectOne(id: number) {
    setSelectedCaseIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  function toggleGroupCollapse(moduleId: number) {
    setCollapsedGroupIds((prev) => {
      const next = new Set(prev);
      if (next.has(moduleId)) {
        next.delete(moduleId);
      } else {
        next.add(moduleId);
      }
      return next;
    });
  }

  async function handleQuickAddKeyDown(e: ReactKeyboardEvent<HTMLInputElement>) {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (!selectedModule || !canEditTestCases || isQuickAdding) return;

    const trimmed = quickTitle.trim();
    if (!trimmed) {
      setQuickAddError('Enter a test case title first.');
      return;
    }

    setQuickAddError(null);
    setIsQuickAdding(true);
    try {
      const created = await createTestCaseApi(project.id, {
        moduleId: selectedModule.id,
        title: trimmed,
        priority: 'Medium',
        type: 'Functional',
        automationStatus: 'Manual',
      });
      setQuickTitle('');
      onShowToast(`Created ${created.caseKey}: "${created.title}".`);
      triggerReload(true);
    } catch (err) {
      if (err instanceof ApiError) {
        setQuickAddError(err.message);
      } else {
        setQuickAddError('Failed to quick-add test case.');
      }
    } finally {
      setIsQuickAdding(false);
    }
  }

  async function handleQuickClone(tc: TestCaseSummaryDto) {
    if (!canEditTestCases || cloningId !== null) return;
    setCloningId(tc.id);
    try {
      const cloned = await cloneTestCaseApi(tc.id);
      onShowToast(`Cloned ${tc.caseKey} as ${cloned.caseKey}.`);
      triggerReload(true);
    } catch (err) {
      if (err instanceof ApiError) {
        onShowToast(err.message);
      } else {
        onShowToast('Failed to clone test case.');
      }
    } finally {
      setCloningId(null);
    }
  }

  function handleOpenCreateDrawer() {
    const defaultModuleId = selectedModuleId ?? flatModules[0]?.node.id;
    if (!defaultModuleId) return;
    setDrawerMode({ kind: 'create', defaultModuleId });
  }

  function handleDrawerCreated(created: TestCaseDetailDto) {
    setDrawerMode({ kind: 'edit', testCaseId: created.id });
    onShowToast(`Created ${created.caseKey}.`);
    triggerReload(true);
  }

  function handleDrawerUpdated(updated: TestCaseDetailDto) {
    setCases((prev) =>
      prev.map((row) =>
        row.id === updated.id
          ? {
              ...row,
              moduleId: updated.moduleId,
              moduleName: updated.moduleName,
              modulePath: updated.modulePath,
              title: updated.title,
              priority: updated.priority,
              type: updated.type,
              automationStatus: updated.automationStatus,
              tags: updated.tags,
              stepCount: updated.steps.length,
              version: updated.version,
              rowVersion: updated.rowVersion,
              updatedByUserId: updated.updatedByUserId,
              updatedAt: updated.updatedAt,
            }
          : row,
      ),
    );
    onShowToast(`Saved ${updated.caseKey} (v${updated.version}).`);
    triggerReload(true);
  }

  function handleDrawerCloned(cloned: TestCaseDetailDto) {
    setDrawerMode({ kind: 'edit', testCaseId: cloned.id });
    onShowToast(`Cloned as ${cloned.caseKey}.`);
    triggerReload(true);
  }

  async function handleExport(format: SpreadsheetFormat) {
    if (isExporting) return;
    setExportMenuOpen(false);
    setIsExporting(true);
    try {
      await exportTestCasesApi(project.id, format, {
        moduleId: selectedModuleId,
        includeDescendants,
        search: debouncedSearch,
        priority: priorityFilter,
        type: typeFilter,
        automationStatus: automationFilter,
        tag: tagFilter,
      });
      onShowToast(`Exported test cases as .${format}.`);
    } catch (err) {
      onShowToast(err instanceof ApiError ? err.message : `Failed to export .${format}.`);
    } finally {
      setIsExporting(false);
    }
  }

  const defaultCreateModuleAvailable = selectedModuleId !== null || flatModules.length > 0;

  return (
    <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden bg-slate-50">
      {/* Clickable Breadcrumb & Module Header */}
      <div className="border-b border-slate-200 bg-white px-5 py-3">
        <nav aria-label="Module breadcrumb" className="flex flex-wrap items-center gap-1 text-xs">
          <button
            type="button"
            onClick={() => onSelectModule(null)}
            className={`inline-flex items-center gap-1.5 rounded px-1.5 py-0.5 font-medium transition-colors ${
              selectedModule === null
                ? 'bg-indigo-50 text-indigo-700'
                : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <span className="font-mono text-[11px] font-semibold">{project.code}</span>
            <span>All Modules</span>
          </button>

          {breadcrumb.map((segment, index) => {
            const isLast = index === breadcrumb.length - 1;
            return (
              <div key={segment.id} className="flex items-center gap-1">
                <ChevronRight className="h-3.5 w-3.5 text-slate-300" />
                <button
                  type="button"
                  onClick={() => onSelectModule(segment.id)}
                  className={`rounded px-1.5 py-0.5 transition-colors ${
                    isLast
                      ? 'bg-indigo-50 font-semibold text-indigo-800'
                      : 'font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {segment.name}
                </button>
              </div>
            );
          })}
        </nav>

        <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-semibold text-slate-900">
                {selectedModule ? selectedModule.name : project.name}
              </h1>
              <span
                className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600"
                title={
                  selectedModule && selectedModule.directCaseCount !== selectedModule.caseCount
                    ? `${selectedModule.caseCount} total cases (${selectedModule.directCaseCount} direct)`
                    : undefined
                }
              >
                {selectedModule
                  ? `${selectedModule.caseCount} ${selectedModule.caseCount === 1 ? 'case' : 'cases'}`
                  : `${cases.length} ${cases.length === 1 ? 'case' : 'cases'}`}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              {selectedModule
                ? selectedModule.description || 'No module description provided.'
                : project.description || 'Browse test cases across all modules or select a module on the left.'}
            </p>
          </div>
        </div>
      </div>

      {/* Corporate Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 bg-slate-50/90 px-5 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {/* Search */}
          <div className="relative w-56">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search key or title..."
              aria-label="Search test cases"
              className="w-full rounded-md border border-slate-200 bg-white py-1.5 pr-7 pl-8 text-xs text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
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

          {/* Priority Filter */}
          <select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as TestCasePriority | '')}
            className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          >
            <option value="">All Priorities</option>
            {PRIORITY_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {PRIORITY_META[opt].label}
              </option>
            ))}
          </select>

          {/* Type Filter */}
          <select
            aria-label="Filter by type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as TestCaseType | '')}
            className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          >
            <option value="">All Types</option>
            {TYPE_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>

          {/* Automation Status Filter */}
          <select
            aria-label="Filter by automation status"
            value={automationFilter}
            onChange={(e) => setAutomationFilter(e.target.value as AutomationStatus | '')}
            className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          >
            <option value="">All Automation</option>
            {AUTOMATION_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {AUTOMATION_META[opt].label}
              </option>
            ))}
          </select>

          {/* Tag Filter */}
          <select
            aria-label="Filter by tag"
            value={tagFilter}
            onChange={(e) => setTagFilter(e.target.value)}
            className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          >
            <option value="">All Tags</option>
            {availableTags.map((tag) => (
              <option key={tag} value={tag}>
                #{tag}
              </option>
            ))}
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium text-indigo-600 hover:bg-indigo-50"
            >
              <X className="h-3.5 w-3.5" />
              <span>Clear filters</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Nested vs Folder View Toggle */}
          <div
            role="group"
            aria-label="Repository view mode"
            className="inline-flex rounded-md border border-slate-200 bg-white p-0.5 text-[11px]"
          >
            <button
              type="button"
              onClick={() => setIncludeDescendants(true)}
              className={`inline-flex items-center gap-1 rounded px-2.5 py-1 font-medium transition-colors ${
                includeDescendants
                  ? 'bg-indigo-50 text-indigo-700'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
              title="Show test cases from this module and all sub-modules"
            >
              <FolderTree className="h-3 w-3" />
              <span>Nested View</span>
            </button>
            <button
              type="button"
              onClick={() => setIncludeDescendants(false)}
              className={`inline-flex items-center gap-1 rounded px-2.5 py-1 font-medium transition-colors ${
                !includeDescendants
                  ? 'bg-indigo-50 text-indigo-700'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
              title="Show only test cases directly inside the selected module"
            >
              <Layers className="h-3 w-3" />
              <span>Folder View</span>
            </button>
          </div>

          {/* Export Menu */}
          <div className="relative" ref={exportMenuRef}>
            <button
              type="button"
              disabled={isExporting}
              onClick={() => setExportMenuOpen((prev) => !prev)}
              aria-expanded={exportMenuOpen}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              {isExporting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5 text-slate-500" />
              )}
              <span>Export</span>
              <ChevronDown className="h-3 w-3 text-slate-400" />
            </button>

            {exportMenuOpen && (
              <div className="absolute right-0 z-30 mt-1 w-44 rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
                <button
                  type="button"
                  onClick={() => void handleExport('xlsx')}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-50"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Excel (.xlsx)</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleExport('csv')}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-50"
                >
                  <FileText className="h-3.5 w-3.5 text-indigo-600" />
                  <span>CSV (.csv)</span>
                </button>
              </div>
            )}
          </div>

          {canEditTestCases && (
            <>
              <button
                type="button"
                onClick={() => setIsImportModalOpen(true)}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-slate-500" />
                <span>Import</span>
              </button>

              <button
                type="button"
                onClick={() => setIsAiModalOpen(true)}
                className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Paste from AI</span>
              </button>
            </>
          )}

          <button
            type="button"
            disabled={!canEditTestCases || !defaultCreateModuleAvailable}
            onClick={handleOpenCreateDrawer}
            title={
              !canEditTestCases
                ? project.effectiveRole === 'Developer'
                  ? 'Developers have read-only access to the test repository'
                  : 'Viewers cannot create test cases'
                : !defaultCreateModuleAvailable
                  ? 'Create a module first'
                  : 'Create a new test case'
            }
            className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Test Case</span>
          </button>
        </div>
      </div>

      {/* Inline Quick-Add Case Bar */}
      {canEditTestCases && (
        <div className="border-b border-slate-200 bg-white px-5 py-2">
          {selectedModule ? (
            <div>
              <div className="flex items-center gap-2">
                <Plus className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                <input
                  type="text"
                  maxLength={300}
                  disabled={isQuickAdding}
                  value={quickTitle}
                  onChange={(e) => {
                    setQuickTitle(e.target.value);
                    if (quickAddError) setQuickAddError(null);
                  }}
                  onKeyDown={handleQuickAddKeyDown}
                  placeholder={`Quick-add test case to "${selectedModule.name}" — type a title and press Enter...`}
                  aria-label="Quick-add test case title"
                  className="flex-1 bg-transparent py-1 text-xs text-slate-900 outline-none placeholder:text-slate-400 disabled:opacity-60"
                />
                {isQuickAdding && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-indigo-600">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    <span>Adding...</span>
                  </span>
                )}
              </div>
              {quickAddError && (
                <p className="mt-1 pl-5 text-[11px] text-red-600">{quickAddError}</p>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2 py-0.5 text-[11px] text-slate-400">
              <Plus className="h-3.5 w-3.5 shrink-0" />
              <span>
                Select a module on the left to quick-add test cases inline, or click{' '}
                <strong className="font-medium text-slate-600">+ New Test Case</strong>.
              </span>
            </div>
          )}
        </div>
      )}

      {/* Contextual Bulk Action Bar */}
      {selectedCaseIds.size > 0 && (
        <div className="flex items-center justify-between gap-3 border-b border-indigo-200 bg-indigo-50 px-5 py-2 text-xs">
          <div className="flex items-center gap-2 font-medium text-indigo-900">
            <ListChecks className="h-4 w-4 text-indigo-600" />
            <span>
              {selectedCaseIds.size} {selectedCaseIds.size === 1 ? 'case' : 'cases'} selected
            </span>
          </div>
          <div className="flex items-center gap-2">
            {canEditTestCases && (
              <button
                type="button"
                onClick={() => setIsBulkMoveOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1 text-xs font-medium text-white shadow-xs hover:bg-indigo-700"
              >
                <ArrowRightLeft className="h-3.5 w-3.5" />
                <span>Move to Module</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setSelectedCaseIds(new Set())}
              className="rounded-md border border-indigo-200 bg-white px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100/60"
            >
              Clear selection
            </button>
          </div>
        </div>
      )}

      {/* Repository Table Body */}
      <div className="tcm-scroll flex-1 overflow-y-auto p-5">
        {isLoading ? (
          <div className="flex items-center justify-center py-16 text-xs text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-indigo-600" />
            <span>Loading test cases...</span>
          </div>
        ) : loadError ? (
          <div className="mx-auto max-w-md rounded-xl border border-red-200 bg-white p-6 text-center shadow-2xs">
            <AlertCircle className="mx-auto mb-2 h-6 w-6 text-red-600" />
            <h2 className="text-sm font-semibold text-slate-900">Failed to load test cases</h2>
            <p className="mt-1 text-xs text-slate-500">{loadError}</p>
            <button
              type="button"
              onClick={() => triggerReload(false)}
              className="mt-3 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
            >
              Retry
            </button>
          </div>
        ) : selectedModuleId === null && !includeDescendants ? (
          <div className="mx-auto max-w-lg rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center shadow-2xs">
            <Layers className="mx-auto mb-2.5 h-7 w-7 text-slate-400" />
            <h2 className="text-sm font-semibold text-slate-900">
              Folder View requires a selected module
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Test cases always belong to a module. Pick any module in the left tree, or switch
              to Nested View to browse all cases in {project.name}.
            </p>
            <button
              type="button"
              onClick={() => setIncludeDescendants(true)}
              className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
            >
              <FolderTree className="h-3.5 w-3.5" />
              <span>Switch to Nested View</span>
            </button>
          </div>
        ) : cases.length === 0 ? (
          <div className="mx-auto max-w-lg rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center shadow-2xs">
            <FileText className="mx-auto mb-2.5 h-7 w-7 text-slate-300" />
            <h2 className="text-sm font-semibold text-slate-900">
              {hasActiveFilters ? 'No matching test cases' : 'No test cases here yet'}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {hasActiveFilters
                ? 'Try clearing or adjusting your search and facet filters.'
                : selectedModule
                  ? `Use the Quick-Add bar above or "+ New Test Case" to add cases to ${selectedModule.name}.`
                  : 'Create a module and add your first test case to begin organizing your suite.'}
            </p>
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={handleClearFilters}
                className="mt-3 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Clear filters
              </button>
            ) : (
              canEditTestCases &&
              defaultCreateModuleAvailable && (
                <button
                  type="button"
                  onClick={handleOpenCreateDrawer}
                  className="mt-4 inline-flex items-center gap-1 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>New Test Case</span>
                </button>
              )
            )}
          </div>
        ) : includeDescendants ? (
          <div className="space-y-4">
            {groupedCases.map((group) => {
              const isCollapsed = collapsedGroupIds.has(group.moduleId);
              const groupAllChecked =
                group.cases.length > 0 &&
                group.cases.every((tc) => selectedCaseIds.has(tc.id));

              return (
                <section
                  key={group.moduleId}
                  className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-2xs"
                >
                  <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/80 px-3 py-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <input
                        type="checkbox"
                        checked={groupAllChecked}
                        onChange={() => toggleSelectGroup(group.cases)}
                        aria-label={`Select all cases in ${group.modulePath}`}
                        className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <button
                        type="button"
                        onClick={() => toggleGroupCollapse(group.moduleId)}
                        className="flex min-w-0 items-center gap-1.5 text-left text-xs font-semibold text-slate-800 hover:text-indigo-700"
                      >
                        {isCollapsed ? (
                          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        )}
                        <Folder className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                        <span className="truncate">{group.modulePath}</span>
                      </button>
                      <span className="rounded-full bg-slate-200/70 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                        {group.cases.length}
                      </span>
                    </div>
                  </div>

                  {!isCollapsed && (
                    <TestCaseTable
                      cases={group.cases}
                      selectedIds={selectedCaseIds}
                      showHeader={true}
                      allSelected={groupAllChecked}
                      onToggleSelectAll={() => toggleSelectGroup(group.cases)}
                      onToggleSelectOne={toggleSelectOne}
                      onOpenCase={(id) => setDrawerMode({ kind: 'edit', testCaseId: id })}
                      canEditTestCases={canEditTestCases}
                      canDeleteTestCases={canDeleteTestCases}
                      cloningId={cloningId}
                      onClone={handleQuickClone}
                      onDelete={(tc) =>
                        setDeleteTarget({ id: tc.id, caseKey: tc.caseKey, title: tc.title })
                      }
                    />
                  )}
                </section>
              );
            })}
          </div>
        ) : (
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-2xs">
            <TestCaseTable
              cases={cases}
              selectedIds={selectedCaseIds}
              showHeader={true}
              allSelected={allVisibleSelected}
              onToggleSelectAll={toggleSelectAllVisible}
              onToggleSelectOne={toggleSelectOne}
              onOpenCase={(id) => setDrawerMode({ kind: 'edit', testCaseId: id })}
              canEditTestCases={canEditTestCases}
              canDeleteTestCases={canDeleteTestCases}
              cloningId={cloningId}
              onClone={handleQuickClone}
              onDelete={(tc) =>
                setDeleteTarget({ id: tc.id, caseKey: tc.caseKey, title: tc.title })
              }
            />
          </div>
        )}
      </div>

      {/* Right Slide-Over Drawer */}
      {drawerMode && (
        <TestCaseDrawer
          projectId={project.id}
          mode={drawerMode}
          tree={tree}
          canEditTestCases={canEditTestCases}
          canDeleteTestCases={canDeleteTestCases}
          onClose={() => setDrawerMode(null)}
          onCreated={handleDrawerCreated}
          onUpdated={handleDrawerUpdated}
          onCloned={handleDrawerCloned}
          onRequestDelete={(tc) => setDeleteTarget(tc)}
        />
      )}

      {/* Bulk Move Modal */}
      {isBulkMoveOpen && (
        <BulkMoveTestCasesModal
          testCaseIds={Array.from(selectedCaseIds)}
          tree={tree}
          currentModuleId={selectedModuleId}
          onClose={() => setIsBulkMoveOpen(false)}
          onMoved={(result) => {
            setIsBulkMoveOpen(false);
            setSelectedCaseIds(new Set());
            onShowToast(
              `Moved ${result.movedCount} test ${result.movedCount === 1 ? 'case' : 'cases'}.`,
            );
            triggerReload(true);
          }}
        />
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <DeleteTestCaseModal
          testCase={deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onDeleted={(deletedId) => {
            if (drawerMode?.kind === 'edit' && drawerMode.testCaseId === deletedId) {
              setDrawerMode(null);
            }
            setSelectedCaseIds((prev) => {
              if (!prev.has(deletedId)) return prev;
              const next = new Set(prev);
              next.delete(deletedId);
              return next;
            });
            setDeleteTarget(null);
            onShowToast(`Deleted ${deleteTarget.caseKey}.`);
            triggerReload(true);
          }}
        />
      )}

      {/* Spreadsheet Import Modal */}
      {isImportModalOpen && (
        <SpreadsheetImportModal
          project={project}
          tree={tree}
          selectedModuleId={selectedModuleId}
          canManageModules={canManageModules}
          onClose={() => setIsImportModalOpen(false)}
          onImported={(result) => {
            setIsImportModalOpen(false);
            const modSuffix =
              result.modulesCreatedCount > 0
                ? ` and created ${result.modulesCreatedCount} module${result.modulesCreatedCount === 1 ? '' : 's'}`
                : '';
            onShowToast(
              `Imported ${result.createdCount} test ${result.createdCount === 1 ? 'case' : 'cases'}${modSuffix}.`,
            );
            triggerReload(true);
          }}
        />
      )}

      {/* Paste from AI Bulk Modal */}
      {isAiModalOpen && (
        <PasteFromAiModal
          project={project}
          tree={tree}
          selectedModuleId={selectedModuleId}
          canManageModules={canManageModules}
          onClose={() => setIsAiModalOpen(false)}
          onImported={(result) => {
            setIsAiModalOpen(false);
            const modSuffix =
              result.modulesCreatedCount > 0
                ? ` and created ${result.modulesCreatedCount} module${result.modulesCreatedCount === 1 ? '' : 's'}`
                : '';
            onShowToast(
              `Saved ${result.createdCount} AI test ${result.createdCount === 1 ? 'case' : 'cases'}${modSuffix}.`,
            );
            triggerReload(true);
          }}
        />
      )}
    </div>
  );
}

interface TestCaseTableProps {
  cases: TestCaseSummaryDto[];
  selectedIds: Set<number>;
  showHeader: boolean;
  allSelected: boolean;
  onToggleSelectAll: () => void;
  onToggleSelectOne: (id: number) => void;
  onOpenCase: (id: number) => void;
  canEditTestCases: boolean;
  canDeleteTestCases: boolean;
  cloningId: number | null;
  onClone: (tc: TestCaseSummaryDto) => void;
  onDelete: (tc: TestCaseSummaryDto) => void;
}

function TestCaseTable({
  cases,
  selectedIds,
  showHeader,
  allSelected,
  onToggleSelectAll,
  onToggleSelectOne,
  onOpenCase,
  canEditTestCases,
  canDeleteTestCases,
  cloningId,
  onClone,
  onDelete,
}: TestCaseTableProps) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left text-xs">
        {showHeader && (
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/50 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
              <th className="w-9 px-3 py-2">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={onToggleSelectAll}
                  aria-label="Select all visible test cases"
                  className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
              </th>
              <th className="w-24 px-2 py-2">Key</th>
              <th className="px-2 py-2">Title</th>
              <th className="w-24 px-2 py-2">Priority</th>
              <th className="w-28 px-2 py-2">Type</th>
              <th className="w-32 px-2 py-2">Automation</th>
              <th className="w-44 px-2 py-2">Tags</th>
              {(canEditTestCases || canDeleteTestCases) && (
                <th className="w-20 px-3 py-2 text-right">Actions</th>
              )}
            </tr>
          </thead>
        )}
        <tbody className="divide-y divide-slate-100">
          {cases.map((tc) => {
            const isChecked = selectedIds.has(tc.id);
            const priorityMeta = PRIORITY_META[tc.priority];
            const automationMeta = AUTOMATION_META[tc.automationStatus];
            const visibleTags = tc.tags.slice(0, 2);
            const extraTagCount = tc.tags.length - visibleTags.length;

            return (
              <tr
                key={tc.id}
                onClick={() => onOpenCase(tc.id)}
                className={`group cursor-pointer transition-colors ${
                  isChecked ? 'bg-indigo-50/60 hover:bg-indigo-50' : 'hover:bg-slate-50'
                }`}
              >
                <td
                  className="px-3 py-2"
                  onClick={(e) => {
                    e.stopPropagation();
                  }}
                >
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => onToggleSelectOne(tc.id)}
                    aria-label={`Select ${tc.caseKey}`}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                </td>

                <td className="px-2 py-2 whitespace-nowrap">
                  <span className="inline-block rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                    {tc.caseKey}
                  </span>
                </td>

                <td className="max-w-md px-2 py-2">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-medium text-slate-900 group-hover:text-indigo-700">
                      {tc.title}
                    </span>
                    {tc.stepCount > 0 && (
                      <span
                        className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500"
                        title={`${tc.stepCount} test ${tc.stepCount === 1 ? 'step' : 'steps'}`}
                      >
                        {tc.stepCount} {tc.stepCount === 1 ? 'step' : 'steps'}
                      </span>
                    )}
                  </div>
                </td>

                <td className="px-2 py-2 whitespace-nowrap">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${priorityMeta.className}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${priorityMeta.dotClass}`} />
                    {priorityMeta.label}
                  </span>
                </td>

                <td className="px-2 py-2 whitespace-nowrap text-slate-600">{tc.type}</td>

                <td className="px-2 py-2 whitespace-nowrap">
                  <span
                    className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${automationMeta.className}`}
                  >
                    {automationMeta.label}
                  </span>
                </td>

                <td className="px-2 py-2">
                  <div className="flex flex-wrap items-center gap-1">
                    {visibleTags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600"
                      >
                        #{tag}
                      </span>
                    ))}
                    {extraTagCount > 0 && (
                      <span
                        className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500"
                        title={tc.tags.slice(2).join(', ')}
                      >
                        +{extraTagCount}
                      </span>
                    )}
                  </div>
                </td>

                {(canEditTestCases || canDeleteTestCases) && (
                  <td
                    className="px-3 py-2 text-right whitespace-nowrap"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="inline-flex items-center gap-1 opacity-70 transition-opacity group-hover:opacity-100">
                      {canEditTestCases && (
                        <button
                          type="button"
                          disabled={cloningId === tc.id}
                          onClick={() => onClone(tc)}
                          title="Clone test case"
                          aria-label={`Clone ${tc.caseKey}`}
                          className="rounded p-1 text-slate-500 hover:bg-slate-200/70 hover:text-indigo-700 disabled:opacity-40"
                        >
                          {cloningId === tc.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      )}
                      {canDeleteTestCases && (
                        <button
                          type="button"
                          onClick={() => onDelete(tc)}
                          title="Delete test case"
                          aria-label={`Delete ${tc.caseKey}`}
                          className="rounded p-1 text-slate-500 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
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
  );
}
