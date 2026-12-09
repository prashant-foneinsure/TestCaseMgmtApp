import { useCallback, useEffect, useState } from 'react';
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
  getIssuesBoardItemClosePath,
  getIssuesBoardItemDrawerPath,
  getIssuesListClosePath,
  getWorkItemDetailPath,
  type IssuesSubView,
  type WorkspaceRouteState,
} from '../../utils/workspaceNavigation';
import { DeleteWorkItemModal } from './DeleteWorkItemModal';
import { IssuesBoardView } from './IssuesBoardView';
import { IssuesListView } from './IssuesListView';
import { WorkItemDrawer, type WorkItemDrawerMode } from './WorkItemDrawer';

interface IssuesWorkspaceProps {
  project: ProjectDto;
  routeState: WorkspaceRouteState;
  canEditWorkItems: boolean;
  canDeleteWorkItems: boolean;
  onSelectIssuesView: (view: IssuesSubView) => void;
  onShowToast: (message: string, tone?: 'success' | 'warning' | 'error') => void;
}

interface CreateDrawerState {
  defaultParentId: number | null;
  defaultType?: WorkItemType;
  returnToWorkItemId: number | null;
}

/**
 * Coordinates the Issues pillar list, Kanban board, URL-synced drawer, and modals.
 */
export function IssuesWorkspace({
  project,
  routeState,
  canEditWorkItems,
  canDeleteWorkItems,
  onSelectIssuesView,
  onShowToast,
}: IssuesWorkspaceProps) {
  const location = useLocation();
  const navigate = useNavigate();

  const [members, setMembers] = useState<ProjectMemberDto[]>([]);
  const [parentCandidates, setParentCandidates] = useState<WorkItemSummaryDto[]>([]);
  const [catalogNonce, setCatalogNonce] = useState(0);
  const [listRefreshNonce, setListRefreshNonce] = useState(0);

  const [createState, setCreateState] = useState<CreateDrawerState | null>(null);
  const [patchedDetail, setPatchedDetail] = useState<WorkItemDetailDto | null>(null);
  const [commentCountPatch, setCommentCountPatch] = useState<{
    workItemId: number;
    count: number;
    nonce: number;
  } | null>(null);
  const [linkedTestCountPatch, setLinkedTestCountPatch] = useState<{
    workItemId: number;
    count: number;
    nonce: number;
  } | null>(null);
  const [deletedItemPatch, setDeletedItemPatch] = useState<{
    workItemId: number;
    nonce: number;
  } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    id: number;
    workItemKey: string;
    title: string;
  } | null>(null);

  // Load project members for Assignee filters and drawer selector
  useEffect(() => {
    const controller = new AbortController();
    getProjectMembersApi(project.id, controller.signal)
      .then((list) => {
        if (!controller.signal.aborted) {
          setMembers(list);
        }
      })
      .catch(() => {
        // Non-fatal fallback; filter still supports Unassigned / current user
      });
    return () => controller.abort();
  }, [project.id]);

  // Load unfiltered project work items for Parent selector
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

  // Clear local create mode if a URL workItemId is navigated
  useEffect(() => {
    if (routeState.selectedWorkItemId !== null) {
      setCreateState(null);
    }
  }, [project.id, routeState.selectedWorkItemId]);

  useEffect(() => {
    setCreateState(null);
    setDeleteTarget(null);
    setPatchedDetail(null);
  }, [project.id]);

  const isBoardView = routeState.issuesView === 'board';

  const getItemOpenPath = useCallback(
    (workItemId: number) =>
      isBoardView
        ? getIssuesBoardItemDrawerPath(project.id, workItemId, location.search)
        : getWorkItemDetailPath(project.id, workItemId, location.search),
    [isBoardView, project.id, location.search],
  );

  const getItemClosePath = useCallback(
    () =>
      isBoardView
        ? getIssuesBoardItemClosePath(project.id, location.search)
        : getIssuesListClosePath(project.id, location.search),
    [isBoardView, project.id, location.search],
  );

  const handleOpenWorkItem = useCallback(
    (workItemId: number) => {
      setCreateState(null);
      navigate(getItemOpenPath(workItemId));
    },
    [getItemOpenPath, navigate],
  );

  const handleCloseDrawer = useCallback(() => {
    if (createState) {
      const returnId = createState.returnToWorkItemId;
      setCreateState(null);
      if (returnId !== null) {
        navigate(getItemOpenPath(returnId));
      }
      return;
    }
    navigate(getItemClosePath());
  }, [createState, getItemOpenPath, getItemClosePath, navigate]);

  const handleOpenCreate = useCallback(
    (defaultType?: WorkItemType) => {
      if (!canEditWorkItems) return;
      if (routeState.selectedWorkItemId !== null) {
        navigate(getItemClosePath());
      }
      setCreateState({
        defaultParentId: null,
        defaultType,
        returnToWorkItemId: null,
      });
    },
    [canEditWorkItems, routeState.selectedWorkItemId, getItemClosePath, navigate],
  );

  const handleCreateChild = useCallback(
    (parentId: number) => {
      if (!canEditWorkItems) return;
      navigate(getItemClosePath());
      setCreateState({
        defaultParentId: parentId,
        defaultType: 'Task',
        returnToWorkItemId: parentId,
      });
    },
    [canEditWorkItems, getItemClosePath, navigate],
  );

  const handleCreated = useCallback(
    (created: WorkItemDetailDto) => {
      setCreateState(null);
      setCatalogNonce((n) => n + 1);
      setListRefreshNonce((n) => n + 1);
      onShowToast(`Created ${created.workItemKey}.`);
      navigate(getItemOpenPath(created.id));
    },
    [getItemOpenPath, navigate, onShowToast],
  );

  const handleWorkItemUpdated = useCallback((updated: WorkItemDetailDto) => {
    setPatchedDetail(updated);
    setCatalogNonce((n) => n + 1);
  }, []);

  const handleCommentCountChanged = useCallback((workItemId: number, count: number) => {
    setCommentCountPatch((prev) => ({
      workItemId,
      count,
      nonce: (prev?.nonce ?? 0) + 1,
    }));
  }, []);

  const handleLinkedTestCasesChanged = useCallback((workItemId: number, count: number) => {
    setLinkedTestCountPatch((prev) => ({
      workItemId,
      count,
      nonce: (prev?.nonce ?? 0) + 1,
    }));
  }, []);

  const handleDeleted = useCallback(
    (deletedId: number) => {
      const deletedKey = deleteTarget?.workItemKey ?? `#${deletedId}`;
      setDeleteTarget(null);
      setDeletedItemPatch((prev) => ({
        workItemId: deletedId,
        nonce: (prev?.nonce ?? 0) + 1,
      }));
      setCatalogNonce((n) => n + 1);
      setListRefreshNonce((n) => n + 1);
      onShowToast(`Deleted ${deletedKey}.`);
      if (routeState.selectedWorkItemId === deletedId) {
        navigate(getItemClosePath(), { replace: true });
      }
    },
    [
      deleteTarget?.workItemKey,
      routeState.selectedWorkItemId,
      getItemClosePath,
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
      {routeState.issuesView === 'board' ? (
        <IssuesBoardView
          project={project}
          members={members}
          canEditWorkItems={canEditWorkItems}
          selectedWorkItemId={routeState.selectedWorkItemId}
          refreshNonce={listRefreshNonce}
          patchedDetail={patchedDetail}
          commentCountPatch={commentCountPatch}
          linkedTestCountPatch={linkedTestCountPatch}
          deletedItemPatch={deletedItemPatch}
          onOpenWorkItem={handleOpenWorkItem}
          onOpenCreate={handleOpenCreate}
          onWorkItemUpdated={handleWorkItemUpdated}
          onShowToast={onShowToast}
        />
      ) : (
        <IssuesListView
          project={project}
          issuesView={routeState.issuesView}
          members={members}
          canEditWorkItems={canEditWorkItems}
          selectedWorkItemId={routeState.selectedWorkItemId}
          refreshNonce={listRefreshNonce}
          patchedDetail={patchedDetail}
          commentCountPatch={commentCountPatch}
          linkedTestCountPatch={linkedTestCountPatch}
          deletedItemPatch={deletedItemPatch}
          onSelectIssuesView={onSelectIssuesView}
          onOpenWorkItem={handleOpenWorkItem}
          onOpenCreate={handleOpenCreate}
          onWorkItemUpdated={handleWorkItemUpdated}
          onShowToast={onShowToast}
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
          isModalOpenAbove={Boolean(deleteTarget)}
          onClose={handleCloseDrawer}
          onOpenWorkItem={handleOpenWorkItem}
          onCreateChild={handleCreateChild}
          onCreated={handleCreated}
          onUpdated={handleWorkItemUpdated}
          onCommentCountChanged={handleCommentCountChanged}
          onLinkedTestCasesChanged={handleLinkedTestCasesChanged}
          onRequestDelete={(wi) => setDeleteTarget(wi)}
          onShowToast={onShowToast}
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
