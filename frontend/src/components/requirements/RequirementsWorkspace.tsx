import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { getProjectMembersApi } from '../../api/projectMembers';
import { getWorkItemsApi } from '../../api/workItems';
import type {
  ProjectDto,
  ProjectMemberDto,
  WorkItemDetailDto,
  WorkItemSummaryDto,
  WorkItemType,
} from '../../types/api';
import {
  getRequirementsItemClosePath,
  getRequirementsItemDrawerPath,
  type WorkspaceRouteState,
} from '../../utils/workspaceNavigation';
import { DeleteWorkItemModal } from '../work-items/DeleteWorkItemModal';
import { TestCaseLinkPickerModal } from '../work-items/TestCaseLinkPickerModal';
import { WorkItemDrawer, type WorkItemDrawerMode } from '../work-items/WorkItemDrawer';
import { RequirementsCoverageView } from './RequirementsCoverageView';
import { RequirementTreeView } from './RequirementTreeView';

interface RequirementsWorkspaceProps {
  project: ProjectDto;
  routeState: WorkspaceRouteState;
  canEditWorkItems: boolean;
  canDeleteWorkItems: boolean;
  onShowToast: (message: string, tone?: 'success' | 'warning' | 'error') => void;
}

interface CreateDrawerState {
  defaultType: WorkItemType;
  defaultParentId: number | null;
  returnToWorkItemId: number | null;
}

interface LinkPickerTarget {
  id: number;
  workItemKey: string;
  title: string;
  linkedIds?: Set<number>;
}

/**
 * Coordinates Requirement Tree and Coverage views with URL-synced WorkItemDrawer (?item=<id>) and link modals.
 */
export function RequirementsWorkspace({
  project,
  routeState,
  canEditWorkItems,
  canDeleteWorkItems,
  onShowToast,
}: RequirementsWorkspaceProps) {
  const location = useLocation();
  const navigate = useNavigate();

  const [members, setMembers] = useState<ProjectMemberDto[]>([]);
  const [parentCandidates, setParentCandidates] = useState<WorkItemSummaryDto[]>([]);
  const [catalogNonce, setCatalogNonce] = useState(0);
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [drawerExternalRefreshNonce, setDrawerExternalRefreshNonce] = useState(0);

  const [expandedTreeIds, setExpandedTreeIds] = useState<Set<number>>(new Set());
  const initializedTreeProjectIdRef = useRef<number>(0);
  const treeScrollTopRef = useRef<{ projectId: number; scrollTop: number }>({
    projectId: 0,
    scrollTop: 0,
  });

  const [createState, setCreateState] = useState<CreateDrawerState | null>(null);
  const [linkPickerTarget, setLinkPickerTarget] = useState<LinkPickerTarget | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    id: number;
    workItemKey: string;
    title: string;
  } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    getProjectMembersApi(project.id, controller.signal)
      .then((list) => {
        if (!controller.signal.aborted) {
          setMembers(list);
        }
      })
      .catch(() => {
        // Non-fatal fallback
      });
    return () => controller.abort();
  }, [project.id]);

  useEffect(() => {
    const controller = new AbortController();
    getWorkItemsApi(project.id, {}, controller.signal)
      .then((list) => {
        if (!controller.signal.aborted) {
          setParentCandidates(list);
        }
      })
      .catch(() => {
        // Non-fatal fallback
      });
    return () => controller.abort();
  }, [project.id, catalogNonce]);

  useEffect(() => {
    if (routeState.selectedWorkItemId !== null) {
      setCreateState(null);
    }
  }, [routeState.selectedWorkItemId]);

  useEffect(() => {
    setCreateState(null);
    setLinkPickerTarget(null);
    setDeleteTarget(null);
  }, [project.id]);

  const epics = useMemo(
    () => parentCandidates.filter((item) => item.type === 'Epic'),
    [parentCandidates],
  );

  const handleOpenWorkItem = useCallback(
    (workItemId: number) => {
      setCreateState(null);
      navigate(
        getRequirementsItemDrawerPath(
          project.id,
          routeState.requirementsView,
          workItemId,
          location.search,
        ),
      );
    },
    [project.id, routeState.requirementsView, location.search, navigate],
  );

  const handleCloseDrawer = useCallback(() => {
    if (createState) {
      const returnId = createState.returnToWorkItemId;
      setCreateState(null);
      if (returnId !== null) {
        navigate(
          getRequirementsItemDrawerPath(
            project.id,
            routeState.requirementsView,
            returnId,
            location.search,
          ),
        );
      }
      return;
    }

    navigate(
      getRequirementsItemClosePath(project.id, routeState.requirementsView, location.search),
    );
  }, [createState, project.id, routeState.requirementsView, location.search, navigate]);

  const handleOpenCreate = useCallback(
    (defaultType: WorkItemType, defaultParentId: number | null = null) => {
      if (!canEditWorkItems) return;
      if (routeState.selectedWorkItemId !== null) {
        navigate(
          getRequirementsItemClosePath(project.id, routeState.requirementsView, location.search),
        );
      }
      setCreateState({
        defaultType,
        defaultParentId,
        returnToWorkItemId: null,
      });
    },
    [
      canEditWorkItems,
      routeState.selectedWorkItemId,
      routeState.requirementsView,
      project.id,
      location.search,
      navigate,
    ],
  );

  const handleCreateChildFromDrawer = useCallback(
    (parentId: number) => {
      if (!canEditWorkItems) return;
      const parent = parentCandidates.find((item) => item.id === parentId);
      const defaultType: WorkItemType =
        parent?.type === 'Epic'
          ? 'Requirement'
          : parent?.type === 'Requirement'
            ? 'Story'
            : 'Task';

      navigate(
        getRequirementsItemClosePath(project.id, routeState.requirementsView, location.search),
      );
      setCreateState({
        defaultType,
        defaultParentId: parentId,
        returnToWorkItemId: parentId,
      });
    },
    [
      canEditWorkItems,
      parentCandidates,
      project.id,
      routeState.requirementsView,
      location.search,
      navigate,
    ],
  );

  const handleCreated = useCallback(
    (created: WorkItemDetailDto) => {
      setCreateState(null);
      if (created.parentId !== null) {
        setExpandedTreeIds((prev) => {
          const next = new Set(prev);
          next.add(created.parentId!);
          return next;
        });
      }
      setCatalogNonce((n) => n + 1);
      setRefreshNonce((n) => n + 1);
      onShowToast(`Created ${created.workItemKey}.`);
      navigate(
        getRequirementsItemDrawerPath(
          project.id,
          routeState.requirementsView,
          created.id,
          location.search,
        ),
      );
    },
    [project.id, routeState.requirementsView, location.search, navigate, onShowToast],
  );

  const handleUpdated = useCallback((_updated: WorkItemDetailDto) => {
    setCatalogNonce((n) => n + 1);
    setRefreshNonce((n) => n + 1);
  }, []);

  const handleLinkedTestCasesChanged = useCallback((_workItemId: number, _nextCount: number) => {
    setRefreshNonce((n) => n + 1);
  }, []);

  const handleDeleted = useCallback(
    (deletedId: number) => {
      const deletedKey = deleteTarget?.workItemKey ?? `#${deletedId}`;
      setDeleteTarget(null);
      setCatalogNonce((n) => n + 1);
      setRefreshNonce((n) => n + 1);
      onShowToast(`Deleted ${deletedKey}.`);
      if (routeState.selectedWorkItemId === deletedId) {
        navigate(
          getRequirementsItemClosePath(project.id, routeState.requirementsView, location.search),
          { replace: true },
        );
      }
    },
    [
      deleteTarget?.workItemKey,
      routeState.selectedWorkItemId,
      routeState.requirementsView,
      project.id,
      location.search,
      navigate,
      onShowToast,
    ],
  );

  const drawerMode: WorkItemDrawerMode | null = createState
    ? {
        kind: 'create',
        defaultParentId: createState.defaultParentId,
        defaultType: createState.defaultType,
      }
    : routeState.selectedWorkItemId !== null
      ? { kind: 'edit', workItemId: routeState.selectedWorkItemId }
      : null;

  return (
    <div className="relative flex min-w-0 flex-1 overflow-hidden">
      {routeState.requirementsView === 'coverage' ? (
        <RequirementsCoverageView
          project={project}
          epics={epics}
          canEditWorkItems={canEditWorkItems}
          selectedWorkItemId={routeState.selectedWorkItemId}
          refreshNonce={refreshNonce}
          onOpenWorkItem={handleOpenWorkItem}
          onOpenLinkPicker={(item) => setLinkPickerTarget(item)}
        />
      ) : (
        <RequirementTreeView
          project={project}
          canEditWorkItems={canEditWorkItems}
          selectedWorkItemId={routeState.selectedWorkItemId}
          refreshNonce={refreshNonce}
          expandedIds={expandedTreeIds}
          initializedTreeProjectIdRef={initializedTreeProjectIdRef}
          onChangeExpandedIds={setExpandedTreeIds}
          scrollTopRef={treeScrollTopRef}
          onOpenWorkItem={handleOpenWorkItem}
          onOpenCreate={handleOpenCreate}
          onOpenLinkPicker={(item) => setLinkPickerTarget(item)}
        />
      )}

      {drawerMode && (
        <WorkItemDrawer
          projectId={project.id}
          mode={drawerMode}
          members={members}
          parentCandidates={parentCandidates}
          canEditWorkItems={canEditWorkItems}
          canDeleteWorkItems={canDeleteWorkItems}
          isModalOpenAbove={Boolean(deleteTarget) || Boolean(linkPickerTarget)}
          externalRefreshNonce={drawerExternalRefreshNonce}
          onClose={handleCloseDrawer}
          onOpenWorkItem={handleOpenWorkItem}
          onCreateChild={handleCreateChildFromDrawer}
          onCreated={handleCreated}
          onUpdated={handleUpdated}
          onCommentCountChanged={() => {}}
          onLinkedTestCasesChanged={handleLinkedTestCasesChanged}
          onRequestDelete={(wi) => setDeleteTarget(wi)}
          onShowToast={onShowToast}
        />
      )}

      {linkPickerTarget && (
        <TestCaseLinkPickerModal
          projectId={project.id}
          workItem={{
            id: linkPickerTarget.id,
            workItemKey: linkPickerTarget.workItemKey,
            title: linkPickerTarget.title,
          }}
          initialLinkedIds={linkPickerTarget.linkedIds}
          onClose={() => setLinkPickerTarget(null)}
          onLinked={() => {
            const key = linkPickerTarget.workItemKey;
            setLinkPickerTarget(null);
            setRefreshNonce((n) => n + 1);
            setDrawerExternalRefreshNonce((n) => n + 1);
            onShowToast(`Updated linked test cases for ${key}.`);
          }}
        />
      )}

      {deleteTarget && (
        <DeleteWorkItemModal
          workItem={deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onDeleted={handleDeleted}
        />
      )}
    </div>
  );
}
