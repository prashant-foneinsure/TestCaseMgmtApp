import {
  AlertCircle,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError } from '../api/client';
import { getModuleTreeApi } from '../api/modules';
import { getProjectByIdApi, getProjectsApi } from '../api/projects';
import { ProjectDashboardView } from '../components/dashboard/ProjectDashboardView';
import { TopNavBar, type WorkspaceTab } from '../components/layout/TopNavBar';
import { DeleteModuleModal } from '../components/modules/DeleteModuleModal';
import { ModuleFormModal } from '../components/modules/ModuleFormModal';
import { ModuleTreeSidebar } from '../components/modules/ModuleTreeSidebar';
import { MoveModuleModal } from '../components/modules/MoveModuleModal';
import { ProjectMembersModal } from '../components/projects/ProjectMembersModal';
import { TestCaseRepositoryPane } from '../components/test-cases/TestCaseRepositoryPane';
import { TestRunsWorkspace } from '../components/test-runs/TestRunsWorkspace';
import { ProjectTrashView } from '../components/trash/ProjectTrashView';
import type { ModuleTreeNodeDto, ProjectDto } from '../types/api';
import {
  collectAllModuleIds,
  collectSubtreeIds,
  findModuleById,
  getModuleBreadcrumb,
} from '../utils/moduleTree';

type ActiveModal =
  | { kind: 'create-root' }
  | { kind: 'create-child'; parent: ModuleTreeNodeDto }
  | { kind: 'edit'; module: ModuleTreeNodeDto }
  | { kind: 'move'; module: ModuleTreeNodeDto }
  | { kind: 'delete'; module: ModuleTreeNodeDto }
  | null;

const VALID_TABS: WorkspaceTab[] = ['repository', 'runs', 'dashboard', 'trash'];

export function ProjectWorkspacePage() {
  const { projectId: rawProjectId, tab: rawTab, runId: rawRunId } = useParams<{
    projectId: string;
    tab?: string;
    runId?: string;
  }>();
  const navigate = useNavigate();

  const projectId = Number(rawProjectId);
  const parsedRunId = rawRunId !== undefined ? Number(rawRunId) : null;
  const selectedRunId =
    parsedRunId !== null && Number.isFinite(parsedRunId) && parsedRunId > 0
      ? parsedRunId
      : null;

  const activeTab: WorkspaceTab =
    rawRunId !== undefined
      ? 'runs'
      : VALID_TABS.includes(rawTab as WorkspaceTab)
        ? (rawTab as WorkspaceTab)
        : 'repository';

  const [projects, setProjects] = useState<ProjectDto[]>([]);
  const [project, setProject] = useState<ProjectDto | null>(null);
  const [tree, setTree] = useState<ModuleTreeNodeDto[]>([]);
  const [treeVersion, setTreeVersion] = useState(0);
  const [isLoadingProject, setIsLoadingProject] = useState(true);
  const [isLoadingTree, setIsLoadingTree] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [selectedModuleId, setSelectedModuleId] = useState<number | null>(null);
  const [expandedIds, setExpandedIds] = useState<Set<number>>(new Set());
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [isTeamModalOpen, setIsTeamModalOpen] = useState(false);

  const [sidebarWidth, setSidebarWidth] = useState(300);
  const isResizingRef = useRef(false);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === message ? null : prev));
    }, 3500);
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
      const clamped = Math.min(520, Math.max(240, e.clientX));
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

  function handleTabChange(nextTab: WorkspaceTab) {
    navigate(`/projects/${projectId}/${nextTab}`);
  }

  function handleSelectRun(nextRunId: number | null) {
    if (nextRunId === null) {
      navigate(`/projects/${projectId}/runs`);
    } else {
      navigate(`/projects/${projectId}/runs/${nextRunId}`);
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
        activeTab={activeTab}
        onTabChange={handleTabChange}
        onOpenProjectTeam={() => setIsTeamModalOpen(true)}
      />

      {toastMessage && (
        <div
          role="status"
          className="fixed right-4 bottom-4 z-50 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-800 shadow-md"
        >
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          <span>{toastMessage}</span>
        </div>
      )}

      {activeTab === 'repository' && project ? (
        <div className="flex flex-1 overflow-hidden">
          <ModuleTreeSidebar
            tree={tree}
            isLoading={isLoadingTree}
            selectedModuleId={selectedModuleId}
            expandedIds={expandedIds}
            canManageModules={canManageModules}
            width={sidebarWidth}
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
        </div>
      ) : activeTab === 'runs' && project ? (
        <TestRunsWorkspace
          project={project}
          tree={tree}
          selectedRunId={selectedRunId}
          canExecuteTestRuns={canExecuteTestRuns}
          canDeleteTestRuns={canDeleteTestRuns}
          onSelectRun={handleSelectRun}
          onShowToast={showToast}
        />
      ) : activeTab === 'dashboard' && project ? (
        <ProjectDashboardView
          project={project}
          onNavigateTab={handleTabChange}
          onSelectRun={(runId) => handleSelectRun(runId)}
        />
      ) : project ? (
        <ProjectTrashView
          project={project}
          tree={tree}
          canManageTrash={canManageTrash}
          onRefreshTree={() => void loadTree(false)}
          onRefreshProjects={() => void refreshProjects()}
          onShowToast={showToast}
        />
      ) : null}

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
