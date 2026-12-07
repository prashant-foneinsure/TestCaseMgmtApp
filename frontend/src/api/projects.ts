import type { CreateProjectRequest, ProjectDto, UpdateProjectRequest } from '../types/api';
import { apiFetch } from './client';

export function getProjectsApi(includeArchived = false): Promise<ProjectDto[]> {
  const query = includeArchived ? '?includeArchived=true' : '';
  return apiFetch<ProjectDto[]>(`/api/projects${query}`);
}

export function getProjectByIdApi(id: number): Promise<ProjectDto> {
  return apiFetch<ProjectDto>(`/api/projects/${id}`);
}

export function createProjectApi(request: CreateProjectRequest): Promise<ProjectDto> {
  return apiFetch<ProjectDto>('/api/projects', {
    method: 'POST',
    body: JSON.stringify(request),
  });
}

export function updateProjectApi(id: number, request: UpdateProjectRequest): Promise<ProjectDto> {
  return apiFetch<ProjectDto>(`/api/projects/${id}`, {
    method: 'PUT',
    body: JSON.stringify(request),
  });
}

export function deleteProjectApi(id: number): Promise<void> {
  return apiFetch<void>(`/api/projects/${id}`, {
    method: 'DELETE',
  });
}
