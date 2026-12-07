import type { ProjectDashboardDto } from '../types/api';
import { apiFetch } from './client';

export function getProjectDashboardApi(
  projectId: number,
  signal?: AbortSignal,
): Promise<ProjectDashboardDto> {
  return apiFetch<ProjectDashboardDto>(`/api/projects/${projectId}/dashboard`, { signal });
}
