import type {
  CreateModuleRequest,
  DeleteModuleResponse,
  ModuleDto,
  ModuleTreeNodeDto,
  MoveModuleRequest,
  UpdateModuleRequest,
} from '../types/api';
import { apiFetch } from './client';

export function getModuleTreeApi(projectId: number): Promise<ModuleTreeNodeDto[]> {
  return apiFetch<ModuleTreeNodeDto[]>(`/api/projects/${projectId}/modules/tree`);
}

export function createModuleApi(projectId: number, request: CreateModuleRequest): Promise<ModuleDto> {
  return apiFetch<ModuleDto>(`/api/projects/${projectId}/modules`, {
    method: 'POST',
    body: JSON.stringify(request),
  });
}

export function updateModuleApi(id: number, request: UpdateModuleRequest): Promise<ModuleDto> {
  return apiFetch<ModuleDto>(`/api/modules/${id}`, {
    method: 'PUT',
    body: JSON.stringify(request),
  });
}

export function moveModuleApi(id: number, request: MoveModuleRequest): Promise<ModuleDto> {
  return apiFetch<ModuleDto>(`/api/modules/${id}/move`, {
    method: 'PUT',
    body: JSON.stringify(request),
  });
}

export function deleteModuleApi(id: number): Promise<DeleteModuleResponse> {
  return apiFetch<DeleteModuleResponse>(`/api/modules/${id}`, {
    method: 'DELETE',
  });
}
