import type {
  CreateTestRunRequest,
  TestRunAttachmentDto,
  TestRunDetailDto,
  TestRunItemDto,
  TestRunStatus,
  TestRunSummaryDto,
  UpdateTestRunItemResultRequest,
  UpdateTestRunRequest,
} from '../types/api';
import { apiFetch, apiFetchBlob } from './client';

export function getTestRunsApi(
  projectId: number,
  status?: TestRunStatus | '',
  signal?: AbortSignal,
): Promise<TestRunSummaryDto[]> {
  const query = new URLSearchParams();
  if (status) {
    query.set('status', status);
  }
  const qs = query.toString();
  const path = qs
    ? `/api/projects/${projectId}/test-runs?${qs}`
    : `/api/projects/${projectId}/test-runs`;
  return apiFetch<TestRunSummaryDto[]>(path, { signal });
}

export function createTestRunApi(
  projectId: number,
  request: CreateTestRunRequest,
): Promise<TestRunDetailDto> {
  return apiFetch<TestRunDetailDto>(`/api/projects/${projectId}/test-runs`, {
    method: 'POST',
    body: JSON.stringify(request),
  });
}

export function getTestRunByIdApi(
  runId: number,
  signal?: AbortSignal,
): Promise<TestRunDetailDto> {
  return apiFetch<TestRunDetailDto>(`/api/test-runs/${runId}`, { signal });
}

export function updateTestRunApi(
  runId: number,
  request: UpdateTestRunRequest,
): Promise<TestRunSummaryDto> {
  return apiFetch<TestRunSummaryDto>(`/api/test-runs/${runId}`, {
    method: 'PUT',
    body: JSON.stringify(request),
  });
}

export function deleteTestRunApi(runId: number): Promise<void> {
  return apiFetch<void>(`/api/test-runs/${runId}`, {
    method: 'DELETE',
  });
}

export function updateTestRunItemResultApi(
  itemId: number,
  request: UpdateTestRunItemResultRequest,
): Promise<TestRunItemDto> {
  return apiFetch<TestRunItemDto>(`/api/test-run-items/${itemId}/result`, {
    method: 'PUT',
    body: JSON.stringify(request),
  });
}

export function uploadTestRunItemAttachmentApi(
  itemId: number,
  file: File,
): Promise<TestRunAttachmentDto> {
  const formData = new FormData();
  formData.append('file', file);
  return apiFetch<TestRunAttachmentDto>(`/api/test-run-items/${itemId}/attachments`, {
    method: 'POST',
    body: formData,
  });
}

export function fetchAttachmentBlobApi(
  attachmentId: number,
  signal?: AbortSignal,
): Promise<Blob> {
  return apiFetchBlob(`/api/attachments/${attachmentId}`, signal);
}

export function deleteAttachmentApi(attachmentId: number): Promise<void> {
  return apiFetch<void>(`/api/attachments/${attachmentId}`, {
    method: 'DELETE',
  });
}
