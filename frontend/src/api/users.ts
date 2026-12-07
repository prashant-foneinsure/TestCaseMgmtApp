import type {
  CreateUserRequest,
  ResetUserPasswordRequest,
  SystemRole,
  UpdateUserRequest,
  UserDetailDto,
} from '../types/api';
import { apiFetch } from './client';

export interface ListUsersParams {
  search?: string;
  isActive?: boolean | '';
  systemRole?: SystemRole | '';
}

export function getUsersApi(
  params: ListUsersParams = {},
  signal?: AbortSignal,
): Promise<UserDetailDto[]> {
  const query = new URLSearchParams();
  if (params.search && params.search.trim().length > 0) {
    query.set('search', params.search.trim());
  }
  if (params.isActive !== undefined && params.isActive !== '') {
    query.set('isActive', String(params.isActive));
  }
  if (params.systemRole) {
    query.set('systemRole', params.systemRole);
  }

  const qs = query.toString();
  const path = qs ? `/api/users?${qs}` : '/api/users';
  return apiFetch<UserDetailDto[]>(path, { signal });
}

export function createUserApi(request: CreateUserRequest): Promise<UserDetailDto> {
  return apiFetch<UserDetailDto>('/api/users', {
    method: 'POST',
    body: JSON.stringify(request),
  });
}

export function updateUserApi(id: number, request: UpdateUserRequest): Promise<UserDetailDto> {
  return apiFetch<UserDetailDto>(`/api/users/${id}`, {
    method: 'PUT',
    body: JSON.stringify(request),
  });
}

export function resetUserPasswordApi(
  id: number,
  request: ResetUserPasswordRequest,
): Promise<UserDetailDto> {
  return apiFetch<UserDetailDto>(`/api/users/${id}/reset-password`, {
    method: 'POST',
    body: JSON.stringify(request),
  });
}
