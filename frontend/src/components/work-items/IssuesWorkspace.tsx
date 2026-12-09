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
  getIssuesListClosePath,
  getWorkItemDetailPath,
  type IssuesSubView,
  type WorkspaceRouteState,
} from '../../utils/workspaceNavigation';
import { PillarPlaceholderView } from '../layout/PillarPlaceholderView';
import { DeleteWorkItemModal } from './DeleteWorkItemModal';
import { IssuesListView } from './IssuesListView';
import { WorkItemDrawer, type WorkItemDrawerMode } from './WorkItemDrawer';

interface IssuesWorkspaceProps {
  project: ProjectDto;
  routeState: WorkspaceRouteState;
  canEditWorkItems: boolean;
  canDeleteWorkItems: boolean;
  onOpenRepository: () => void;
  onSelectIssuesView: (view: IssuesSubView) => void;
  onShowToast: (message: string, tone?: 'success' | 'warning' | 'error') => void;
}

interface CreateDrawerState {
  defaultParentId: number | null;
  defaultType?: WorkItemType;
  returnToWorkItemId: number | null;
}

/**
 * Coordinates the Issues pillar list, Slice 9 Board placeholder, URL-synced drawer, and modals.
 */
export function IssuesWorkspace({
  project,
  routeState,
  canEditWorkItems,
  canDeleteWorkItems,
  onOpenRepository,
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

  // Clear local create mode if project changes or a URL workItemId / board route is navigated
  useEffect(() => {
    if (routeState.selectedWorkItemId !== null || routeState.issuesView === 'board') {
      setCreateState(null);
    }
  }, [project.id, routeState.selectedWorkItemId, routeState.issuesView]);

  useEffect(() => {
    setCreateState(null);
    setDeleteTarget(null);
    setPatchedDetail(null);
  }, [project.id]);

  const handleOpenWorkItem = useCallback(
    (workItemId: number) => {
      setCreateState(null);
      navigate(getWorkItemDetailPath(project.id, workItemId, location.search));
    },
    [project.id, location.search, navigate],
  );

  const handleCloseDrawer = useCallback(() => {
    if (createState) {
      const returnId = createState.returnToWorkItemId;
      setCreateState(null);
      if (returnId !== null) {
        navigate(getWorkItemDetailPath(project.id, returnId, location.search));
      }
      return;
    }
    navigate(getIssuesListClosePath(project.id, location.search));
  }, [createState, project.id, location.search, navigate]);

  const handleOpenCreate = useCallback(
    (defaultType?: WorkItemType) => {
      if (!canEditWorkItems) return;
      if (routeState.selectedWorkItemId !== null) {
        navigate(getIssuesListClosePath(project.id, location.search));
      }
      setCreateState({
        defaultParentId: null,
        defaultType,
        returnToWorkItemId: null,
      });
    },
    [canEditWorkItems, routeState.selectedWorkItemId, project.id, location.search, navigate],
  );

  const handleCreateChild = useCallback(
    (parentId: number) => {
      if (!canEditWorkItems) return;
      navigate(getIssuesListClosePath(project.id, location.search));
      setCreateState({
        defaultParentId: parentId,
        defaultType: 'Task',
        returnToWorkItemId: parentId,
      });
    },
    [canEditWorkItems, project.id, location.search, navigate],
  );

  const handleCreated = useCallback(
    (created: WorkItemDetailDto) => {
      setCreateState(null);
      setCatalogNonce((n) => n + 1);
      setListRefreshNonce((n) => n + 1);
      onShowToast(`Created ${created.workItemKey}.`);
      navigate(getWorkItemDetailPath(project.id, created.id, location.search));
    },
    [project.id, location.search, navigate, onShowToast],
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
        navigate(getIssuesListClosePath(project.id, location.search), { replace: true });
      }
    },
    [
      deleteTarget?.workItemKey,
      routeState.selectedWorkItemId,
      project.id,
      location.search,
      navigate,
      onShowToast,
    ],
  );

  if (routeState.issuesView === 'board') {
    return (
      <PillarPlaceholderView
        project={project}
        routeState={routeState}
        onOpenRepository={onOpenRepository}
        onSelectIssuesView={onSelectIssuesView}
      />
    );
  }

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
