import {
  AlertCircle,
  FileText,
  Folder,
  FolderGit2,
  Loader2,
  PlayCircle,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ApiError } from '../../api/client';
import {
  getDeletedProjectsApi,
  getProjectTrashApi,
  restoreModuleApi,
  restoreProjectApi,
  restoreTestCaseApi,
  restoreTestRunApi,
} from '../../api/trash';
import { useAuth } from '../../context/AuthContext';
import type {
  DeletedModuleDto,
  DeletedProjectDto,
  DeletedTestCaseDto,
  DeletedTestRunDto,
  ModuleTreeNodeDto,
  ProjectDto,
  ProjectTrashDto,
} from '../../types/api';
import { flattenModuleTree } from '../../utils/moduleTree';
import { PRIORITY_META } from '../../utils/testCaseBadges';
import { formatRunDateTime, RUN_STATUS_META } from '../../utils/testRunBadges';

interface ProjectTrashViewProps {
  project: ProjectDto;
  tree: ModuleTreeNodeDto[];
  canManageTrash: boolean;
  onRefreshTree: () => void;
  onRefreshProjects: () => void;
  onShowToast: (message: string) => void;
}

type TrashItemFilter = 'all' | 'modules' | 'testCases' | 'testRuns' | 'projects';

export function ProjectTrashView({
  project,
  tree,
  canManageTrash,
  onRefreshTree,
  onRefreshProjects,
  onShowToast,
}: ProjectTrashViewProps) {
  const { user } = useAuth();
  const isSystemAdmin = user?.systemRole === 'Admin';
  const flatActiveModules = useMemo(() => flattenModuleTree(tree), [tree]);

  const [trash, setTrash] = useState<ProjectTrashDto>({
    modules: [],
    testCases: [],
    testRuns: [],
  });
  const [deletedProjects, setDeletedProjects] = useState<DeletedProjectDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshNonce, setRefreshNonce] = useState(0);

  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState<TrashItemFilter>('all');
  const [restoringKey, setRestoringKey] = useState<string | null>(null);

  // Target module picker when restoring a test case whose original module is still deleted
  const [caseModulePickerTarget, setCaseModulePickerTarget] = useState<DeletedTestCaseDto | null>(
    null,
  );
  const [selectedTargetModuleId, setSelectedTargetModuleId] = useState<number | ''>('');
  const [pickerError, setPickerError] = useState<string | null>(null);

  const loadTrash = useCallback(
    async (signal?: AbortSignal) => {
      if (!canManageTrash && !isSystemAdmin) {
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      setError(null);
      try {
        const [projectTrash, sysProjects] = await Promise.all([
          canManageTrash
            ? getProjectTrashApi(project.id, signal)
            : Promise.resolve<ProjectTrashDto>({ modules: [], testCases: [], testRuns: [] }),
          isSystemAdmin
            ? getDeletedProjectsApi(signal)
            : Promise.resolve<DeletedProjectDto[]>([]),
        ]);
        if (signal?.aborted) return;
        setTrash(projectTrash);
        setDeletedProjects(sysProjects);
      } catch (err) {
        if (signal?.aborted) return;
        setError(err instanceof ApiError ? err.message : 'Unable to load Trash items.');
      } finally {
        if (!signal?.aborted) {
          setIsLoading(false);
        }
      }
    },
    [canManageTrash, isSystemAdmin, project.id],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadTrash(controller.signal);
    return () => controller.abort();
  }, [loadTrash, refreshNonce]);

  const term = search.trim().toLowerCase();

  const filteredModules = useMemo(() => {
    if (!term) return trash.modules;
    return trash.modules.filter(
      (m) =>
        m.name.toLowerCase().includes(term) ||
        (m.description?.toLowerCase().includes(term) ?? false) ||
        (m.parentName?.toLowerCase().includes(term) ?? false),
    );
  }, [trash.modules, term]);

  const filteredCases = useMemo(() => {
    if (!term) return trash.testCases;
    return trash.testCases.filter(
      (tc) =>
        tc.caseKey.toLowerCase().includes(term) ||
        tc.title.toLowerCase().includes(term) ||
        tc.moduleName.toLowerCase().includes(term),
    );
  }, [trash.testCases, term]);

  const filteredRuns = useMemo(() => {
    if (!term) return trash.testRuns;
    return trash.testRuns.filter(
      (r) =>
        r.name.toLowerCase().includes(term) ||
        (r.environment?.toLowerCase().includes(term) ?? false) ||
        r.createdByName.toLowerCase().includes(term),
    );
  }, [trash.testRuns, term]);

  const filteredProjects = useMemo(() => {
    if (!term) return deletedProjects;
    return deletedProjects.filter(
      (p) =>
        p.code.toLowerCase().includes(term) ||
        p.name.toLowerCase().includes(term) ||
        (p.description?.toLowerCase().includes(term) ?? false),
    );
  }, [deletedProjects, term]);

  async function handleRestoreModule(mod: DeletedModuleDto) {
    const key = `module-${mod.id}`;
    setRestoringKey(key);
    try {
      const res = await restoreModuleApi(mod.id);
      const renamedNotice =
        res.restoredName !== mod.name ? ` (renamed to "${res.restoredName}" to avoid conflict)` : '';
      const casesSuffix =
        res.restoredTestCasesCount > 0
          ? ` and ${res.restoredTestCasesCount} test ${res.restoredTestCasesCount === 1 ? 'case' : 'cases'}`
          : '';
      onShowToast(
        `Restored ${res.restoredModulesCount} module${res.restoredModulesCount === 1 ? '' : 's'}${casesSuffix}${renamedNotice}.`,
      );
      onRefreshTree();
      setRefreshNonce((n) => n + 1);
    } catch (err) {
      onShowToast(err instanceof ApiError ? err.message : 'Failed to restore module.');
    } finally {
      setRestoringKey(null);
    }
  }

  async function handleRestoreTestCase(tc: DeletedTestCaseDto, targetModuleId?: number) {
    if (tc.moduleIsDeleted && targetModuleId === undefined) {
      setCaseModulePickerTarget(tc);
      setSelectedTargetModuleId(flatActiveModules[0]?.node.id ?? '');
      setPickerError(null);
      return;
    }

    const key = `case-${tc.id}`;
    setRestoringKey(key);
    setPickerError(null);
    try {
      const res = await restoreTestCaseApi(
        tc.id,
        targetModuleId !== undefined ? { targetModuleId } : undefined,
      );
      setCaseModulePickerTarget(null);
      onShowToast(`Restored ${res.caseKey}: "${res.title}".`);
      onRefreshTree();
      setRefreshNonce((n) => n + 1);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'MODULE_IN_TRASH') {
        setCaseModulePickerTarget(tc);
        setSelectedTargetModuleId(flatActiveModules[0]?.node.id ?? '');
        setPickerError(err.message);
      } else if (caseModulePickerTarget) {
        setPickerError(err instanceof ApiError ? err.message : 'Failed to restore test case.');
      } else {
        onShowToast(err instanceof ApiError ? err.message : 'Failed to restore test case.');
      }
    } finally {
      setRestoringKey(null);
    }
  }

  async function handleRestoreTestRun(run: DeletedTestRunDto) {
    const key = `run-${run.id}`;
    setRestoringKey(key);
    try {
      const res = await restoreTestRunApi(run.id);
      onShowToast(`Restored test run "${res.name}".`);
      setRefreshNonce((n) => n + 1);
    } catch (err) {
      onShowToast(err instanceof ApiError ? err.message : 'Failed to restore test run.');
    } finally {
      setRestoringKey(null);
    }
  }

  async function handleRestoreProject(proj: DeletedProjectDto) {
    const key = `project-${proj.id}`;
    setRestoringKey(key);
    try {
      const restored = await restoreProjectApi(proj.id);
      onShowToast(`Restored project ${restored.code} — ${restored.name}.`);
      onRefreshProjects();
      setRefreshNonce((n) => n + 1);
    } catch (err) {
      onShowToast(err instanceof ApiError ? err.message : 'Failed to restore project.');
    } finally {
      setRestoringKey(null);
    }
  }

  if (!canManageTrash && !isSystemAdmin) {
    return (
      <div className="flex min-w-0 flex-1 items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md rounded-xl border border-slate-200 bg-white p-8 text-center shadow-2xs">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-600 ring-1 ring-amber-200">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <h2 className="text-sm font-semibold text-slate-900">Trash Access Restricted</h2>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
            Inspecting and restoring deleted modules, test cases, and test runs requires{' '}
            <strong className="font-medium text-slate-700">Project Admin</strong> or{' '}
            <strong className="font-medium text-slate-700">QA Lead</strong> permissions.
          </p>
        </div>
      </div>
    );
  }

  const totalCount =
    trash.modules.length +
    trash.testCases.length +
    trash.testRuns.length +
    (isSystemAdmin ? deletedProjects.length : 0);

  const visibleTotalCount =
    (filterType === 'all' || filterType === 'modules' ? filteredModules.length : 0) +
    (filterType === 'all' || filterType === 'testCases' ? filteredCases.length : 0) +
    (filterType === 'all' || filterType === 'testRuns' ? filteredRuns.length : 0) +
    (isSystemAdmin && (filterType === 'all' || filterType === 'projects')
      ? filteredProjects.length
      : 0);

  return (
    <div className="tcm-scroll min-w-0 flex-1 overflow-y-auto bg-slate-50">
      <div className="mx-auto max-w-6xl space-y-5 p-5 sm:p-6">
        {/* Header */}
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Trash2 className="h-4 w-4 text-slate-500" />
              <h1 className="text-base font-semibold text-slate-900">
                Trash Bin — {project.name}
              </h1>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                {totalCount} {totalCount === 1 ? 'item' : 'items'}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Restore soft-deleted modules (with their matching branch), test cases, and test runs.
              Duplicate active module names are automatically suffixed with{' '}
              <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[10px]">
                (Restored)
              </code>
              .
            </p>
          </div>

          <button
            type="button"
            onClick={() => setRefreshNonce((n) => n + 1)}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 self-start rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        {/* Search & Type Filters */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative max-w-sm flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search deleted items..."
              className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pr-8 pl-8 text-xs text-slate-900 outline-none placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear trash search"
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'All', count: totalCount },
                { id: 'modules', label: 'Modules', count: trash.modules.length },
                { id: 'testCases', label: 'Test Cases', count: trash.testCases.length },
                { id: 'testRuns', label: 'Test Runs', count: trash.testRuns.length },
                ...(isSystemAdmin
                  ? [
                      {
                        id: 'projects' as const,
                        label: 'Projects',
                        count: deletedProjects.length,
                      },
                    ]
                  : []),
              ] as { id: TrashItemFilter; label: string; count: number }[]
            ).map((pill) => {
              const active = filterType === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setFilterType(pill.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <span>{pill.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[10px] ${
                      active ? 'bg-indigo-500 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {pill.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {isLoading ? (
          <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-16 text-xs text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-indigo-600" />
            <span>Loading Trash...</span>
          </div>
        ) : visibleTotalCount === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
            <Trash2 className="mx-auto mb-2.5 h-7 w-7 text-slate-300" />
            <p className="text-sm font-medium text-slate-800">
              {term ? 'No matching items in Trash' : 'Trash is empty'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {term
                ? 'Try clearing your search filter or switching item types.'
                : 'Soft-deleted modules, test cases, and test runs will appear here.'}
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Deleted Modules */}
            {(filterType === 'all' || filterType === 'modules') && filteredModules.length > 0 && (
              <TrashSection
                title="Deleted Modules"
                icon={Folder}
                count={filteredModules.length}
              >
                <div className="divide-y divide-slate-100">
                  {filteredModules.map((mod) => {
                    const isRestoring = restoringKey === `module-${mod.id}`;
                    return (
                      <div
                        key={mod.id}
                        className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold text-slate-900">{mod.name}</span>
                            {mod.parentIsDeleted ? (
                              <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700 ring-1 ring-amber-200">
                                Parent "{mod.parentName}" deleted — promotes to Root
                              </span>
                            ) : mod.parentName ? (
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                                Under: {mod.parentName}
                              </span>
                            ) : (
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                                Root module
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                            <span>
                              Branch includes {mod.cascadeDescendantCount} sub-
                              {mod.cascadeDescendantCount === 1 ? 'module' : 'modules'},{' '}
                              {mod.cascadeTestCaseCount}{' '}
                              {mod.cascadeTestCaseCount === 1 ? 'case' : 'cases'}
                            </span>
                            <span className="text-slate-300">•</span>
                            <span>Deleted {formatRunDateTime(mod.deletedAt)}</span>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={restoringKey !== null}
                          onClick={() => void handleRestoreModule(mod)}
                          className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-md border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100 disabled:opacity-50 sm:self-center"
                        >
                          {isRestoring ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <RotateCcw className="h-3.5 w-3.5" />
                          )}
                          <span>Restore Branch</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </TrashSection>
            )}

            {/* Deleted Test Cases */}
            {(filterType === 'all' || filterType === 'testCases') && filteredCases.length > 0 && (
              <TrashSection
                title="Deleted Test Cases"
                icon={FileText}
                count={filteredCases.length}
              >
                <div className="divide-y divide-slate-100">
                  {filteredCases.map((tc) => {
                    const isRestoring = restoringKey === `case-${tc.id}`;
                    const prioMeta = PRIORITY_META[tc.priority];
                    return (
                      <div
                        key={tc.id}
                        className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                              {tc.caseKey}
                            </span>
                            <span className="text-xs font-semibold text-slate-900">{tc.title}</span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${prioMeta.className}`}
                            >
                              {prioMeta.label}
                            </span>
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                              {tc.type}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                            <span>
                              Module:{' '}
                              <strong className="font-medium text-slate-700">
                                {tc.moduleName}
                              </strong>
                            </span>
                            {tc.moduleIsDeleted && (
                              <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700 ring-1 ring-amber-200">
                                Module is in Trash
                              </span>
                            )}
                            <span className="text-slate-300">•</span>
                            <span>
                              Deleted by {tc.updatedByName} on {formatRunDateTime(tc.deletedAt)}
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={restoringKey !== null}
                          onClick={() => void handleRestoreTestCase(tc)}
                          className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-md border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100 disabled:opacity-50 sm:self-center"
                        >
                          {isRestoring ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <RotateCcw className="h-3.5 w-3.5" />
                          )}
                          <span>{tc.moduleIsDeleted ? 'Restore to Module...' : 'Restore'}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </TrashSection>
            )}

            {/* Deleted Test Runs */}
            {(filterType === 'all' || filterType === 'testRuns') && filteredRuns.length > 0 && (
              <TrashSection
                title="Deleted Test Runs"
                icon={PlayCircle}
                count={filteredRuns.length}
              >
                <div className="divide-y divide-slate-100">
                  {filteredRuns.map((run) => {
                    const isRestoring = restoringKey === `run-${run.id}`;
                    const statusMeta = RUN_STATUS_META[run.status];
                    return (
                      <div
                        key={run.id}
                        className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold text-slate-900">{run.name}</span>
                            {run.environment && (
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                                {run.environment}
                              </span>
                            )}
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${statusMeta.badgeClass}`}
                            >
                              {statusMeta.label}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                            <span>
                              {run.itemCount} {run.itemCount === 1 ? 'case' : 'cases'}
                            </span>
                            <span className="text-slate-300">•</span>
                            <span>Created by {run.createdByName}</span>
                            <span className="text-slate-300">•</span>
                            <span>Deleted {formatRunDateTime(run.deletedAt)}</span>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={restoringKey !== null}
                          onClick={() => void handleRestoreTestRun(run)}
                          className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-md border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100 disabled:opacity-50 sm:self-center"
                        >
                          {isRestoring ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <RotateCcw className="h-3.5 w-3.5" />
                          )}
                          <span>Restore Run</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </TrashSection>
            )}

            {/* Deleted Projects (System Admin only) */}
            {isSystemAdmin &&
              (filterType === 'all' || filterType === 'projects') &&
              filteredProjects.length > 0 && (
                <TrashSection
                  title="Deleted Projects (System Admin)"
                  icon={FolderGit2}
                  count={filteredProjects.length}
                >
                  <div className="divide-y divide-slate-100">
                    {filteredProjects.map((proj) => {
                      const isRestoring = restoringKey === `project-${proj.id}`;
                      return (
                        <div
                          key={proj.id}
                          className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-indigo-700 ring-1 ring-indigo-200">
                                {proj.code}
                              </span>
                              <span className="text-xs font-semibold text-slate-900">
                                {proj.name}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500">
                              {proj.description || 'No description'} • Deleted{' '}
                              {formatRunDateTime(proj.deletedAt)}
                            </p>
                          </div>

                          <button
                            type="button"
                            disabled={restoringKey !== null}
                            onClick={() => void handleRestoreProject(proj)}
                            className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-md border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100 disabled:opacity-50 sm:self-center"
                          >
                            {isRestoring ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <RotateCcw className="h-3.5 w-3.5" />
                            )}
                            <span>Restore Project</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </TrashSection>
              )}
          </div>
        )}
      </div>

      {/* Target Module Picker Modal when restoring case whose module is still deleted */}
      {caseModulePickerTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="restore-case-modal-title"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
              <h2 id="restore-case-modal-title" className="text-sm font-semibold text-slate-900">
                Restore {caseModulePickerTarget.caseKey}
              </h2>
              <button
                type="button"
                onClick={() => setCaseModulePickerTarget(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 p-5 text-xs">
              <p className="text-slate-600">
                Original module{' '}
                <strong className="font-semibold text-slate-800">
                  "{caseModulePickerTarget.moduleName}"
                </strong>{' '}
                is currently in Trash. Choose an active module to restore{' '}
                <strong className="font-semibold text-slate-800">
                  {caseModulePickerTarget.title}
                </strong>{' '}
                into, or restore the original module first.
              </p>

              {pickerError && (
                <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-[11px] text-red-700">
                  {pickerError}
                </div>
              )}

              {flatActiveModules.length === 0 ? (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-800">
                  This project has no active modules yet. Restore a module from Trash first.
                </div>
              ) : (
                <div>
                  <label
                    htmlFor="restore-target-module"
                    className="mb-1 block text-xs font-medium text-slate-700"
                  >
                    Target Active Module
                  </label>
                  <select
                    id="restore-target-module"
                    value={selectedTargetModuleId}
                    onChange={(e) => setSelectedTargetModuleId(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  >
                    {flatActiveModules.map(({ node, depth }) => (
                      <option key={node.id} value={node.id}>
                        {'— '.repeat(depth)}
                        {node.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-5 py-3">
              <button
                type="button"
                onClick={() => setCaseModulePickerTarget(null)}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  flatActiveModules.length === 0 ||
                  selectedTargetModuleId === '' ||
                  restoringKey !== null
                }
                onClick={() => {
                  if (typeof selectedTargetModuleId === 'number') {
                    void handleRestoreTestCase(caseModulePickerTarget, selectedTargetModuleId);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {restoringKey === `case-${caseModulePickerTarget.id}` && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                <span>Restore Here</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function TrashSection({
  title,
  icon: Icon,
  count,
  children,
}: {
  title: string;
  icon: typeof Folder;
  count: number;
  children: React.ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs">
      <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-5 py-2.5">
        <div className="flex items-center gap-2">
          <Icon className="h-4 w-4 text-slate-500" />
          <h2 className="text-xs font-semibold tracking-wide text-slate-800 uppercase">{title}</h2>
        </div>
        <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200">
          {count}
        </span>
      </div>
      {children}
    </section>
  );
}
