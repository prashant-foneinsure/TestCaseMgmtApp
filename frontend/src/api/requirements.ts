import type {
  CoverageStatus,
  RequirementsCoverageResponseDto,
  RequirementTreeNodeDto,
  WorkItemPriority,
  WorkItemStatus,
  WorkItemType,
} from '../types/api';
import { apiFetch } from './client';

export interface ListRequirementsCoverageParams {
  search?: string;
  type?: WorkItemType | '';
  status?: WorkItemStatus | '';
  priority?: WorkItemPriority | '';
  coverageStatus?: CoverageStatus | '';
  epicId?: number | null;
}

/**
 * Fetches the active Epic -> Requirement -> Story hierarchy with execution coverage roll-ups.
 */
export function getRequirementsTreeApi(
  projectId: number,
  signal?: AbortSignal,
): Promise<RequirementTreeNodeDto[]> {
  return apiFetch<RequirementTreeNodeDto[]>(`/api/projects/${projectId}/requirements/tree`, {
    signal,
  });
}

/**
 * Fetches project-level requirements coverage summary plus filterable Requirement and Story items.
 */
export function getRequirementsCoverageApi(
  projectId: number,
  params: ListRequirementsCoverageParams = {},
  signal?: AbortSignal,
): Promise<RequirementsCoverageResponseDto> {
  const query = new URLSearchParams();

  if (params.search && params.search.trim().length > 0) {
    query.set('search', params.search.trim());
  }
  if (params.type) {
    query.set('type', params.type);
  }
  if (params.status) {
    query.set('status', params.status);
  }
  if (params.priority) {
    query.set('priority', params.priority);
  }
  if (params.coverageStatus) {
    query.set('coverageStatus', params.coverageStatus);
  }
  if (params.epicId !== undefined && params.epicId !== null) {
    query.set('epicId', String(params.epicId));
  }

  const qs = query.toString();
  const path = qs
    ? `/api/projects/${projectId}/requirements/coverage?${qs}`
    : `/api/projects/${projectId}/requirements/coverage`;

  return apiFetch<RequirementsCoverageResponseDto>(path, { signal });
}
