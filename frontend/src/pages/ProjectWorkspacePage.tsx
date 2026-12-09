import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ApiError } from '../api/client';
import { getModuleTreeApi } from '../api/modules';
import { getProjectByIdApi, getProjectsApi } from '../api/projects';
import { ProjectDashboardView } from '../components/dashboard/ProjectDashboardView';
import { TopNavBar } from '../components/layout/TopNavBar';
import { WorkspaceRail } from '../components/layout/WorkspaceRail';
import { DeleteModuleModal } from '../components/modules/DeleteModuleModal';
import { ModuleFormModal } from '../components/modules/ModuleFormModal';
import { ModuleTreeSidebar } from '../components/modules/ModuleTreeSidebar';
import { MoveModuleModal } from '../components/modules/MoveModuleModal';
import { ProjectMembersModal } from '../components/projects/ProjectMembersModal';
import { RequirementsWorkspace } from '../components/requirements/RequirementsWorkspace';
import { TestCaseRepositoryPane } from '../components/test-cases/TestCaseRepositoryPane';
import { TestRunsWorkspace } from '../components/test-runs/TestRunsWorkspace';
import { ProjectTrashView } from '../components/trash/ProjectTrashView';
import { IssuesWorkspace } from '../components/work-items/IssuesWorkspace';
import type { ModuleTreeNodeDto, ProjectDto } from '../types/api';
import {
  collectAllModuleIds,
  collectSubtreeIds,
  findModuleById,
  getModuleBreadcrumb,
} from '../utils/moduleTree';
import {
  getIssuesSubViewPath,
  getPillarDefaultPath,
  getProjectSwitchTargetPath,
  getRequirementsSubViewPath,
  getTestingSubViewPath,
  resolveWorkspaceRoute,
  type IssuesSubView,
  type ProductPillar,
  type RequirementsSubView,
  type TestingSubView,
} from '../utils/workspaceNavigation';

type ActiveModal =
  | { kind: 'create-root' }
  | { kind: 'create-child'; parent: ModuleTreeNodeDto }
  | { kind: 'edit'; module: ModuleTreeNodeDto }
  | { kind: 'move'; module: ModuleTreeNodeDto }
  | { kind: 'delete'; module: ModuleTreeNodeDto }
  | null;

export function ProjectWorkspacePage() {
  const { projectId: rawProjectId } = useParams<{ projectId: string }>();
  const location = useLocation();
  const navigate = useNavigate();

  const projectId = Number(rawProjectId);
  const routeState = useMemo(
    () => resolveWorkspaceRoute(location.pathname, location.search),
    [location.pathname, location.search],
  );
  const selectedRunId = routeState.selectedRunId;

  const [projects, setProjects] = useState<ProjectDto[]>([]);
  const [project, setProject] = useState<ProjectDto | null>(null);
  const [tree, setTree] = useState<ModuleTreeNodeDto[]>([]);
  const [treeVersion, setTreeVersion] = useState(0);
  const [isLoadingProject, setIsLoadingProject] = useState(true);
  const [isLoadingTree, setIsLoadingTree] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    message: string;
    tone: 'success' | 'warning' | 'error';
  } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const [selectedModuleId, setSelectedModuleId] = useState<number | null>(null);
  const [expandedIds, setExpandedIds] = useState<Set<number>>(new Set());
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [isTeamModalOpen, setIsTeamModalOpen] = useState(false);

  const [sidebarWidth, setSidebarWidth] = useState(300);
  const isResizingRef = useRef(false);
  const workspaceBodyRef = useRef<HTMLDivElement | null>(null);
  const moduleTreeScrollStateRef = useRef<{ projectId: number; scrollTop: number }>({
    projectId: 0,
    scrollTop: 0,
  });

  const showToast = useCallback(
    (message: string, tone: 'success' | 'warning' | 'error' = 'success') => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      setToast({ message, tone });
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
        toastTimerRef.current = null;
      }, 3500);
    },
    [],
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const refreshProjects = useCallback(async () => {
    try {
      const allProjects = await getProjectsApi(false);
      setProjects(allProjects);
    } catch {
      // Non-fatal background refresh
    }
  }, []);

  const loadTree = useCallback(async (expandRoots = false) => {
    if (!Number.isFinite(projectId) || projectId <= 0) return;
    setIsLoadingTree(true);
    try {
      const data = await getModuleTreeApi(projectId);
      setTree(data);
      setTreeVersion((v) => v + 1);
      if (expandRoots) {
        setExpandedIds(new Set(data.map((root) => root.id)));
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Unable to load module tree.');
      }
    } finally {
      setIsLoadingTree(false);
    }
  }, [projectId]);

  useEffect(() => {
    if (!Number.isFinite(projectId) || projectId <= 0) {
      setError('Invalid project ID.');
      setIsLoadingProject(false);
      setIsLoadingTree(false);
      return;
    }

    let cancelled = false;
    setIsLoadingProject(true);
    setError(null);
    setSelectedModuleId(null);

    Promise.all([getProjectByIdApi(projectId), getProjectsApi(false)])
      .then(([current, allProjects]) => {
        if (cancelled) return;
        setProject(current);
        setProjects(allProjects);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof ApiError) {
          setError(err.message);
        } else {
          setError('Unable to load project.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingProject(false);
        }
      });

    void loadTree(true);

    return () => {
      cancelled = true;
    };
  }, [projectId, loadTree]);

  useEffect(() => {
    function handleMouseMove(e: MouseEvent) {
      if (!isResizingRef.current) return;
      const containerLeft = workspaceBodyRef.current?.getBoundingClientRect().left ?? 0;
      const clamped = Math.min(520, Math.max(240, e.clientX - containerLeft));
      setSidebarWidth(clamped);
    }
    function handleMouseUp() {
      isResizingRef.current = false;
    }
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, []);

  const selectedModule = useMemo(
    () => (selectedModuleId !== null ? findModuleById(tree, selectedModuleId) : null),
    [tree, selectedModuleId],
  );

  const breadcrumb = useMemo(
    () => (selectedModuleId !== null ? getModuleBreadcrumb(tree, selectedModuleId) : []),
    [tree, selectedModuleId],
  );

  const canManageModules =
    project?.effectiveRole === 'Admin' || project?.effectiveRole === 'QALead';
  const canEditTestCases =
    project?.effectiveRole === 'Admin' ||
    project?.effectiveRole === 'QALead' ||
    project?.effectiveRole === 'Tester';
  const canDeleteTestCases =
    project?.effectiveRole === 'Admin' || project?.effectiveRole === 'QALead';
  const canExecuteTestRuns = canEditTestCases;
  const canDeleteTestRuns = canDeleteTestCases;
  const canManageTrash = canManageModules;
  const canEditWorkItems =
    project?.effectiveRole === 'Admin' ||
    project?.effectiveRole === 'QALead' ||
    project?.effectiveRole === 'Tester' ||
    project?.effectiveRole === 'Developer';
  const canDeleteWorkItems =
    project?.effectiveRole === 'Admin' || project?.effectiveRole === 'QALead';

  function handlePillarChange(nextPillar: ProductPillar) {
    navigate(getPillarDefaultPath(projectId, nextPillar));
  }

  function handleSelectTestingView(nextView: TestingSubView) {
    navigate(getTestingSubViewPath(projectId, nextView, routeState.runsBaseSegment));
  }

  function handleSelectRequirementsView(nextView: RequirementsSubView) {
    navigate(getRequirementsSubViewPath(projectId, nextView));
  }

  function handleSelectIssuesView(nextView: IssuesSubView) {
    navigate(getIssuesSubViewPath(projectId, nextView));
  }

  function handleSelectProject(nextProjectId: number) {
    navigate(getProjectSwitchTargetPath(nextProjectId, location.pathname, location.search));
  }

  function handleSelectRun(nextRunId: number | null) {
    const base = routeState.runsBaseSegment;
    if (nextRunId === null) {
      navigate(`/projects/${projectId}/${base}`);
    } else {
      navigate(`/projects/${projectId}/${base}/${nextRunId}`);
    }
  }

  function handleToggleExpand(id: number) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  function handleExpandAll() {
    setExpandedIds(new Set(collectAllModuleIds(tree)));
  }

  function handleCollapseAll() {
    setExpandedIds(new Set());
  }

  if (isLoadingProject) {
    return (
      <div className="flex h-screen flex-col bg-slate-50">
        <TopNavBar />
        <div className="flex flex-1 items-center justify-center text-xs text-slate-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-indigo-600" />
          <span>Loading workspace...</span>
        </div>
      </div>
    );
  }

  if (error && !project) {
    return (
      <div className="flex h-screen flex-col bg-slate-50">
        <TopNavBar />
        <div className="flex flex-1 items-center justify-center p-6">
          <div className="max-w-md rounded-xl border border-red-200 bg-white p-6 text-center shadow-xs">
            <AlertCircle className="mx-auto mb-2 h-6 w-6 text-red-600" />
            <h2 className="text-sm font-semibold text-slate-900">Cannot open project</h2>
            <p className="mt-1 text-xs text-slate-500">{error}</p>
            <Link
              to="/projects"
              className="mt-4 inline-block rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
            >
              Back to Projects
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-slate-50">
      <TopNavBar
        projects={projects}
        currentProject={project}
        activePillar={routeState.pillar}
        onPillarChange={handlePillarChange}
        onSelectProject={handleSelectProject}
        onOpenProjectTeam={() => setIsTeamModalOpen(true)}
      />

      {toast && (
        <div
          role="status"
          className={`fixed right-4 bottom-4 z-50 flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium shadow-md ${
            toast.tone === 'warning'
              ? 'border-amber-200 bg-amber-50 text-amber-900'
              : toast.tone === 'error'
                ? 'border-red-200 bg-red-50 text-red-800'
                : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          {toast.tone === 'warning' ? (
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
          ) : toast.tone === 'error' ? (
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {project && (
        <div className="flex min-w-0 flex-1 overflow-hidden">
          <WorkspaceRail
            routeState={routeState}
            onSelectTestingView={handleSelectTestingView}
            onSelectRequirementsView={handleSelectRequirementsView}
            onSelectIssuesView={handleSelectIssuesView}
          />

          <div ref={workspaceBodyRef} className="flex min-w-0 flex-1 overflow-hidden">
            {routeState.pillar === 'testing' ? (
              routeState.testingView === 'repository' ? (
                <>
                  <ModuleTreeSidebar
                    key={project.id}
                    tree={tree}
                    isLoading={isLoadingTree}
                    selectedModuleId={selectedModuleId}
                    expandedIds={expandedIds}
                    canManageModules={canManageModules}
                    width={sidebarWidth}
                    getSavedScrollTop={() =>
                      moduleTreeScrollStateRef.current.projectId === projectId
                        ? moduleTreeScrollStateRef.current.scrollTop
                        : 0
                    }
                    onScrollTopChange={(scrollTop) => {
                      moduleTreeScrollStateRef.current = { projectId, scrollTop };
                    }}
                    onSelect={setSelectedModuleId}
                    onToggleExpand={handleToggleExpand}
                    onExpandAll={handleExpandAll}
                    onCollapseAll={handleCollapseAll}
                    onCreateRoot={() => setActiveModal({ kind: 'create-root' })}
                    onAddSubmodule={(parent) => setActiveModal({ kind: 'create-child', parent })}
                    onRename={(node) => setActiveModal({ kind: 'edit', module: node })}
                    onMove={(node) => setActiveModal({ kind: 'move', module: node })}
                    onDelete={(node) => setActiveModal({ kind: 'delete', module: node })}
                  />

                  {/* Resize Handle */}
                  <div
                    role="separator"
                    aria-orientation="vertical"
                    aria-label="Resize module sidebar"
                    onMouseDown={() => {
                      isResizingRef.current = true;
                    }}
                    className="w-1 shrink-0 cursor-col-resize bg-transparent transition-colors hover:bg-indigo-400/50"
                  />

                  <TestCaseRepositoryPane
                    project={project}
                    tree={tree}
                    treeVersion={treeVersion}
                    breadcrumb={breadcrumb}
                    selectedModule={selectedModule}
                    canManageModules={canManageModules}
                    canEditTestCases={canEditTestCases}
                    canDeleteTestCases={canDeleteTestCases}
                    onSelectModule={setSelectedModuleId}
                    onRefreshTree={() => void loadTree(false)}
                    onShowToast={showToast}
                  />
                </>
              ) : routeState.testingView === 'runs' ? (
                <TestRunsWorkspace
                  project={project}
                  tree={tree}
                  selectedRunId={selectedRunId}
                  canExecuteTestRuns={canExecuteTestRuns}
                  canDeleteTestRuns={canDeleteTestRuns}
                  canManageTestRunBugs={canEditWorkItems}
                  canDeleteWorkItems={canDeleteWorkItems}
                  onSelectRun={handleSelectRun}
                  onShowToast={showToast}
                />
              ) : routeState.testingView === 'dashboard' ? (
                <ProjectDashboardView
                  project={project}
                  onNavigateTab={handleSelectTestingView}
                  onSelectRun={(runId) => handleSelectRun(runId)}
                />
              ) : (
                <ProjectTrashView
                  project={project}
                  tree={tree}
                  canManageTrash={canManageTrash}
                  onRefreshTree={() => void loadTree(false)}
                  onRefreshProjects={() => void refreshProjects()}
                  onShowToast={showToast}
                />
              )
            ) : routeState.pillar === 'issues' ? (
              <IssuesWorkspace
                project={project}
                routeState={routeState}
                canEditWorkItems={canEditWorkItems}
                canDeleteWorkItems={canDeleteWorkItems}
                onOpenRepository={() => handleSelectTestingView('repository')}
                onSelectIssuesView={handleSelectIssuesView}
                onShowToast={showToast}
              />
            ) : (
              <RequirementsWorkspace
                project={project}
                routeState={routeState}
                canEditWorkItems={canEditWorkItems}
                canDeleteWorkItems={canDeleteWorkItems}
                onShowToast={showToast}
              />
            )}
          </div>
        </div>
      )}

      {activeModal &&
        (activeModal.kind === 'create-root' ||
          activeModal.kind === 'create-child' ||
          activeModal.kind === 'edit') &&
        project && (
          <ModuleFormModal
            projectId={project.id}
            mode={activeModal}
            onClose={() => setActiveModal(null)}
            onSaved={(saved) => {
              if (activeModal.kind === 'create-child') {
                setExpandedIds((prev) => {
                  const next = new Set(prev);
                  next.add(activeModal.parent.id);
                  return next;
                });
              }
              setSelectedModuleId(saved.id);
              setActiveModal(null);
              showToast(
                activeModal.kind === 'edit'
                  ? `Updated module "${saved.name}".`
                  : `Created module "${saved.name}".`,
              );
              void loadTree(false);
            }}
          />
        )}

      {activeModal?.kind === 'move' && (
        <MoveModuleModal
          module={activeModal.module}
          tree={tree}
          onClose={() => setActiveModal(null)}
          onMoved={(moved) => {
            if (moved.parentId !== null) {
              setExpandedIds((prev) => {
                const next = new Set(prev);
                next.add(moved.parentId!);
                return next;
              });
            }
            setSelectedModuleId(moved.id);
            setActiveModal(null);
            showToast(`Moved "${moved.name}".`);
            void loadTree(false);
          }}
        />
      )}

      {activeModal?.kind === 'delete' && (
        <DeleteModuleModal
          module={activeModal.module}
          onClose={() => setActiveModal(null)}
          onDeleted={(result) => {
            const deletedSubtree = collectSubtreeIds(activeModal.module);
            if (selectedModuleId !== null && deletedSubtree.has(selectedModuleId)) {
              setSelectedModuleId(activeModal.module.parentId);
            }
            setActiveModal(null);
            const deletedCasesSuffix =
              result.deletedCasesCount && result.deletedCasesCount > 0
                ? ` and ${result.deletedCasesCount} test ${result.deletedCasesCount === 1 ? 'case' : 'cases'}`
                : '';
            showToast(
              `Soft-deleted ${result.deletedCount} module${result.deletedCount === 1 ? '' : 's'}${deletedCasesSuffix}.`,
            );
            void loadTree(false);
          }}
        />
      )}

      {isTeamModalOpen && project && (
        <ProjectMembersModal
          project={project}
          onClose={() => setIsTeamModalOpen(false)}
          onProjectUpdated={(updated) => {
            setProject(updated);
            void refreshProjects();
          }}
          onProjectDeleted={() => {
            setIsTeamModalOpen(false);
            navigate('/projects', { replace: true });
          }}
          onShowToast={showToast}
        />
      )}
    </div>
  );
}
