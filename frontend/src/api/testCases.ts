import type {
  AutomationStatus,
  BulkMoveTestCasesRequest,
  BulkMoveTestCasesResponse,
  CloneTestCaseRequest,
  CreateTestCaseRequest,
  TestCaseDetailDto,
  TestCaseHistoryDto,
  TestCasePriority,
  TestCaseSummaryDto,
  TestCaseType,
  UpdateTestCaseRequest,
} from '../types/api';
import { apiFetch } from './client';

export interface ListTestCasesParams {
  moduleId?: number | null;
  includeDescendants?: boolean;
  search?: string;
  priority?: TestCasePriority | '';
  type?: TestCaseType | '';
  automationStatus?: AutomationStatus | '';
  tag?: string;
}

export function getTestCasesApi(
  projectId: number,
  params: ListTestCasesParams = {},
  signal?: AbortSignal,
): Promise<TestCaseSummaryDto[]> {
  const query = new URLSearchParams();

  if (params.moduleId !== undefined && params.moduleId !== null) {
    query.set('moduleId', String(params.moduleId));
  }
  if (params.includeDescendants !== undefined) {
    query.set('includeDescendants', String(params.includeDescendants));
  }
  if (params.search && params.search.trim().length > 0) {
    query.set('search', params.search.trim());
  }
  if (params.priority) {
    query.set('priority', params.priority);
  }
  if (params.type) {
    query.set('type', params.type);
  }
  if (params.automationStatus) {
    query.set('automationStatus', params.automationStatus);
  }
  if (params.tag && params.tag.trim().length > 0) {
    query.set('tag', params.tag.trim());
  }

  const qs = query.toString();
  const path = qs
    ? `/api/projects/${projectId}/test-cases?${qs}`
    : `/api/projects/${projectId}/test-cases`;

  return apiFetch<TestCaseSummaryDto[]>(path, { signal });
}

export function getTestCaseByIdApi(id: number, signal?: AbortSignal): Promise<TestCaseDetailDto> {
  return apiFetch<TestCaseDetailDto>(`/api/test-cases/${id}`, { signal });
}

export function createTestCaseApi(
  projectId: number,
  request: CreateTestCaseRequest,
): Promise<TestCaseDetailDto> {
  return apiFetch<TestCaseDetailDto>(`/api/projects/${projectId}/test-cases`, {
    method: 'POST',
    body: JSON.stringify(request),
  });
}

export function updateTestCaseApi(
  id: number,
  request: UpdateTestCaseRequest,
): Promise<TestCaseDetailDto> {
  return apiFetch<TestCaseDetailDto>(`/api/test-cases/${id}`, {
    method: 'PUT',
    body: JSON.stringify(request),
  });
}

export function cloneTestCaseApi(
  id: number,
  request?: CloneTestCaseRequest,
): Promise<TestCaseDetailDto> {
  return apiFetch<TestCaseDetailDto>(`/api/test-cases/${id}/clone`, {
    method: 'POST',
    body: request ? JSON.stringify(request) : undefined,
  });
}

export function bulkMoveTestCasesApi(
  request: BulkMoveTestCasesRequest,
): Promise<BulkMoveTestCasesResponse> {
  return apiFetch<BulkMoveTestCasesResponse>('/api/test-cases/bulk-move', {
    method: 'PUT',
    body: JSON.stringify(request),
  });
}

export function deleteTestCaseApi(id: number): Promise<void> {
  return apiFetch<void>(`/api/test-cases/${id}`, {
    method: 'DELETE',
  });
}

export function getTestCaseHistoryApi(
  id: number,
  signal?: AbortSignal,
): Promise<TestCaseHistoryDto[]> {
  return apiFetch<TestCaseHistoryDto[]>(`/api/test-cases/${id}/history`, { signal });
}
