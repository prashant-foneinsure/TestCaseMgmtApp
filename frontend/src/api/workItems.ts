import type {
  CreateWorkItemCommentRequest,
  CreateWorkItemRequest,
  LinkedTestCaseDto,
  LinkWorkItemTestCasesRequest,
  UpdateWorkItemCommentRequest,
  UpdateWorkItemRequest,
  UpdateWorkItemStatusRequest,
  WorkItemCommentDto,
  WorkItemDetailDto,
  WorkItemHistoryDto,
  WorkItemPriority,
  WorkItemStatus,
  WorkItemSummaryDto,
  WorkItemType,
} from '../types/api';
import { apiFetch } from './client';

export interface ListWorkItemsParams {
  type?: WorkItemType | '';
  status?: WorkItemStatus | '';
  priority?: WorkItemPriority | '';
  assigneeUserId?: number | null;
  unassigned?: boolean;
  parentId?: number | null;
  search?: string;
}

function buildWorkItemsQuery(params: ListWorkItemsParams): URLSearchParams {
  const query = new URLSearchParams();

  if (params.type) {
    query.set('type', params.type);
  }
  if (params.status) {
    query.set('status', params.status);
  }
  if (params.priority) {
    query.set('priority', params.priority);
  }
  if (params.unassigned) {
    query.set('unassigned', 'true');
  } else if (params.assigneeUserId !== undefined && params.assigneeUserId !== null) {
    query.set('assigneeUserId', String(params.assigneeUserId));
  }
  if (params.parentId !== undefined && params.parentId !== null) {
    query.set('parentId', String(params.parentId));
  }
  if (params.search && params.search.trim().length > 0) {
    query.set('search', params.search.trim());
  }

  return query;
}

/**
 * Lists project work items filtered by optional type, status, priority, assignee, parent, or search query.
 */
export function getWorkItemsApi(
  projectId: number,
  params: ListWorkItemsParams = {},
  signal?: AbortSignal,
): Promise<WorkItemSummaryDto[]> {
  const qs = buildWorkItemsQuery(params).toString();
  const path = qs
    ? `/api/projects/${projectId}/work-items?${qs}`
    : `/api/projects/${projectId}/work-items`;

  return apiFetch<WorkItemSummaryDto[]>(path, { signal });
}

/**
 * Fetches full work item details including parent, direct children, and Base64 rowVersion.
 */
export function getWorkItemByIdApi(id: number, signal?: AbortSignal): Promise<WorkItemDetailDto> {
  return apiFetch<WorkItemDetailDto>(`/api/work-items/${id}`, { signal });
}

/**
 * Creates a new work item in the given project.
 */
export function createWorkItemApi(
  projectId: number,
  request: CreateWorkItemRequest,
): Promise<WorkItemDetailDto> {
  return apiFetch<WorkItemDetailDto>(`/api/projects/${projectId}/work-items`, {
    method: 'POST',
    body: JSON.stringify(request),
  });
}

/**
 * Updates a work item with optimistic concurrency protection via rowVersion.
 */
export function updateWorkItemApi(
  id: number,
  request: UpdateWorkItemRequest,
): Promise<WorkItemDetailDto> {
  return apiFetch<WorkItemDetailDto>(`/api/work-items/${id}`, {
    method: 'PUT',
    body: JSON.stringify(request),
  });
}

/**
 * Transitions a work item status inline with optimistic concurrency protection via rowVersion.
 */
export function updateWorkItemStatusApi(
  id: number,
  request: UpdateWorkItemStatusRequest,
): Promise<WorkItemDetailDto> {
  return apiFetch<WorkItemDetailDto>(`/api/work-items/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify(request),
  });
}

/**
 * Soft-deletes a work item (Admin / QALead only).
 */
export function deleteWorkItemApi(id: number): Promise<void> {
  return apiFetch<void>(`/api/work-items/${id}`, {
    method: 'DELETE',
  });
}

/**
 * Lists newest-first field audit history entries for a work item.
 */
export function getWorkItemHistoryApi(
  id: number,
  signal?: AbortSignal,
): Promise<WorkItemHistoryDto[]> {
  return apiFetch<WorkItemHistoryDto[]>(`/api/work-items/${id}/history`, { signal });
}

/**
 * Lists chronological comments on a work item.
 */
export function getWorkItemCommentsApi(
  id: number,
  signal?: AbortSignal,
): Promise<WorkItemCommentDto[]> {
  return apiFetch<WorkItemCommentDto[]>(`/api/work-items/${id}/comments`, { signal });
}

/**
 * Posts a new comment on a work item.
 */
export function createWorkItemCommentApi(
  id: number,
  request: CreateWorkItemCommentRequest,
): Promise<WorkItemCommentDto> {
  return apiFetch<WorkItemCommentDto>(`/api/work-items/${id}/comments`, {
    method: 'POST',
    body: JSON.stringify(request),
  });
}

/**
 * Updates an existing comment (author only).
 */
export function updateWorkItemCommentApi(
  commentId: number,
  request: UpdateWorkItemCommentRequest,
): Promise<WorkItemCommentDto> {
  return apiFetch<WorkItemCommentDto>(`/api/work-item-comments/${commentId}`, {
    method: 'PUT',
    body: JSON.stringify(request),
  });
}

/**
 * Soft-deletes a comment (author or Admin / QALead).
 */
export function deleteWorkItemCommentApi(commentId: number): Promise<void> {
  return apiFetch<void>(`/api/work-item-comments/${commentId}`, {
    method: 'DELETE',
  });
}

/**
 * Lists active test cases linked to a work item along with their latest execution status.
 */
export function getWorkItemTestCasesApi(
  workItemId: number,
  signal?: AbortSignal,
): Promise<LinkedTestCaseDto[]> {
  return apiFetch<LinkedTestCaseDto[]>(`/api/work-items/${workItemId}/test-cases`, { signal });
}

/**
 * Links one or more test cases to a work item idempotently and returns the updated linked list.
 */
export function linkWorkItemTestCasesApi(
  workItemId: number,
  request: LinkWorkItemTestCasesRequest,
): Promise<LinkedTestCaseDto[]> {
  return apiFetch<LinkedTestCaseDto[]>(`/api/work-items/${workItemId}/test-cases`, {
    method: 'POST',
    body: JSON.stringify(request),
  });
}

/**
 * Unlinks a test case from a work item.
 */
export function unlinkWorkItemTestCaseApi(workItemId: number, testCaseId: number): Promise<void> {
  return apiFetch<void>(`/api/work-items/${workItemId}/test-cases/${testCaseId}`, {
    method: 'DELETE',
  });
}
