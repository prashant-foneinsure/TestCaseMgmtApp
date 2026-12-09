import type {
  AutomationStatus,
  BulkCreateTestCasesRequest,
  BulkCreateTestCasesResponse,
  BulkMoveTestCasesRequest,
  BulkMoveTestCasesResponse,
  CloneTestCaseRequest,
  CreateTestCaseRequest,
  LinkedWorkItemDto,
  TestCaseDetailDto,
  TestCaseHistoryDto,
  TestCasePriority,
  TestCaseSummaryDto,
  TestCaseType,
  UpdateTestCaseRequest,
} from '../types/api';
import { apiDownloadFile, apiFetch } from './client';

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
  const qs = buildListFilterQuery(params).toString();
  const path = qs
    ? `/api/projects/${projectId}/test-cases?${qs}`
    : `/api/projects/${projectId}/test-cases`;

  return apiFetch<TestCaseSummaryDto[]>(path, { signal });
}

function buildListFilterQuery(params: ListTestCasesParams): URLSearchParams {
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

  return query;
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

export function getTestCaseWorkItemsApi(
  id: number,
  signal?: AbortSignal,
): Promise<LinkedWorkItemDto[]> {
  return apiFetch<LinkedWorkItemDto[]>(`/api/test-cases/${id}/work-items`, { signal });
}

export function bulkCreateTestCasesApi(
  projectId: number,
  request: BulkCreateTestCasesRequest,
): Promise<BulkCreateTestCasesResponse> {
  return apiFetch<BulkCreateTestCasesResponse>(`/api/projects/${projectId}/test-cases/bulk`, {
    method: 'POST',
    body: JSON.stringify(request),
  });
}

export type SpreadsheetFormat = 'xlsx' | 'csv';

export function exportTestCasesApi(
  projectId: number,
  format: SpreadsheetFormat,
  params: ListTestCasesParams = {},
): Promise<void> {
  const query = buildListFilterQuery(params);
  query.set('format', format);
  return apiDownloadFile(
    `/api/projects/${projectId}/test-cases/export?${query.toString()}`,
    `test_cases.${format}`,
  );
}

export function downloadImportTemplateApi(
  projectId: number,
  format: SpreadsheetFormat,
): Promise<void> {
  return apiDownloadFile(
    `/api/projects/${projectId}/test-cases/import-template?format=${format}`,
    `test_cases_import_template.${format}`,
  );
}

export interface ImportSpreadsheetOptions {
  defaultModuleId?: number | null;
  createMissingModules?: boolean;
  dryRun?: boolean;
}

export function importTestCasesSpreadsheetApi(
  projectId: number,
  file: File,
  options: ImportSpreadsheetOptions = {},
): Promise<BulkCreateTestCasesResponse> {
  const query = new URLSearchParams();
  if (options.defaultModuleId !== undefined && options.defaultModuleId !== null) {
    query.set('defaultModuleId', String(options.defaultModuleId));
  }
  if (options.createMissingModules !== undefined) {
    query.set('createMissingModules', String(options.createMissingModules));
  }
  if (options.dryRun !== undefined) {
    query.set('dryRun', String(options.dryRun));
  }

  const formData = new FormData();
  formData.append('file', file);

  const qs = query.toString();
  const path = qs
    ? `/api/projects/${projectId}/test-cases/import?${qs}`
    : `/api/projects/${projectId}/test-cases/import`;

  return apiFetch<BulkCreateTestCasesResponse>(path, {
    method: 'POST',
    body: formData,
  });
}
