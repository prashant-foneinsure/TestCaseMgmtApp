import type {
  AddProjectMemberRequest,
  ProjectMemberDto,
  UpdateProjectMemberRoleRequest,
  UserLookupDto,
} from '../types/api';
import { apiFetch } from './client';

export function getProjectMembersApi(
  projectId: number,
  signal?: AbortSignal,
): Promise<ProjectMemberDto[]> {
  return apiFetch<ProjectMemberDto[]>(`/api/projects/${projectId}/members`, { signal });
}

export function getAvailableProjectUsersApi(
  projectId: number,
  search?: string,
  signal?: AbortSignal,
): Promise<UserLookupDto[]> {
  const query = new URLSearchParams();
  if (search && search.trim().length > 0) {
    query.set('search', search.trim());
  }
  const qs = query.toString();
  const path = qs
    ? `/api/projects/${projectId}/available-users?${qs}`
    : `/api/projects/${projectId}/available-users`;
  return apiFetch<UserLookupDto[]>(path, { signal });
}

export function addProjectMemberApi(
  projectId: number,
  request: AddProjectMemberRequest,
): Promise<ProjectMemberDto> {
  return apiFetch<ProjectMemberDto>(`/api/projects/${projectId}/members`, {
    method: 'POST',
    body: JSON.stringify(request),
  });
}

export function updateProjectMemberRoleApi(
  projectId: number,
  memberUserId: number,
  request: UpdateProjectMemberRoleRequest,
): Promise<ProjectMemberDto> {
  return apiFetch<ProjectMemberDto>(`/api/projects/${projectId}/members/${memberUserId}`, {
    method: 'PUT',
    body: JSON.stringify(request),
  });
}

export function removeProjectMemberApi(projectId: number, memberUserId: number): Promise<void> {
  return apiFetch<void>(`/api/projects/${projectId}/members/${memberUserId}`, {
    method: 'DELETE',
  });
}
