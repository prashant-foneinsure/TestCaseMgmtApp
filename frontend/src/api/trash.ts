import type {
  DeletedProjectDto,
  ProjectDto,
  ProjectTrashDto,
  RestoreModuleRequest,
  RestoreModuleResponse,
  RestoreTestCaseRequest,
  RestoreTestCaseResponse,
  RestoreTestRunResponse,
} from '../types/api';
import { apiFetch } from './client';

export function getProjectTrashApi(
  projectId: number,
  signal?: AbortSignal,
): Promise<ProjectTrashDto> {
  return apiFetch<ProjectTrashDto>(`/api/projects/${projectId}/trash`, { signal });
}

export function getDeletedProjectsApi(signal?: AbortSignal): Promise<DeletedProjectDto[]> {
  return apiFetch<DeletedProjectDto[]>('/api/trash/projects', { signal });
}

export function restoreProjectApi(projectId: number): Promise<ProjectDto> {
  return apiFetch<ProjectDto>(`/api/projects/${projectId}/restore`, {
    method: 'POST',
  });
}

export function restoreModuleApi(
  moduleId: number,
  request?: RestoreModuleRequest,
): Promise<RestoreModuleResponse> {
  return apiFetch<RestoreModuleResponse>(`/api/modules/${moduleId}/restore`, {
    method: 'POST',
    body: request ? JSON.stringify(request) : undefined,
  });
}

export function restoreTestCaseApi(
  testCaseId: number,
  request?: RestoreTestCaseRequest,
): Promise<RestoreTestCaseResponse> {
  return apiFetch<RestoreTestCaseResponse>(`/api/test-cases/${testCaseId}/restore`, {
    method: 'POST',
    body: request ? JSON.stringify(request) : undefined,
  });
}

export function restoreTestRunApi(runId: number): Promise<RestoreTestRunResponse> {
  return apiFetch<RestoreTestRunResponse>(`/api/test-runs/${runId}/restore`, {
    method: 'POST',
  });
}
