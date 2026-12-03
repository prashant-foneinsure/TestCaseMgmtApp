export type SystemRole = 'Admin' | 'User';

export type ProjectRole = 'Admin' | 'QALead' | 'Tester' | 'Viewer';

export interface ProblemDetails {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
  code?: string;
  errors?: Record<string, string[]>;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

export interface UserSummaryDto {
  id: number;
  fullName: string;
  email: string;
  systemRole: SystemRole;
  mustChangePassword: boolean;
  isActive: boolean;
}

export interface AuthResponse {
  token: string;
  expiresAt: string;
  mustChangePassword: boolean;
  user: UserSummaryDto;
}

export interface ProjectDto {
  id: number;
  code: string;
  name: string;
  description: string | null;
  nextCaseNumber: number;
  isArchived: boolean;
  createdAt: string;
  effectiveRole: ProjectRole;
}

export interface CreateProjectRequest {
  code: string;
  name: string;
  description: string | null;
}

export interface UpdateProjectRequest {
  code: string | null;
  name: string;
  description: string | null;
  isArchived: boolean;
}

export interface ModuleTreeNodeDto {
  id: number;
  projectId: number;
  parentId: number | null;
  name: string;
  description: string | null;
  sortOrder: number;
  caseCount: number;
  createdAt: string;
  children: ModuleTreeNodeDto[];
}

export interface ModuleDto {
  id: number;
  projectId: number;
  parentId: number | null;
  name: string;
  description: string | null;
  sortOrder: number;
  caseCount: number;
  createdAt: string;
}

export interface CreateModuleRequest {
  parentId: number | null;
  name: string;
  description: string | null;
  sortOrder: number | null;
}

export interface UpdateModuleRequest {
  name: string;
  description: string | null;
  sortOrder: number;
}

export interface MoveModuleRequest {
  newParentId: number | null;
  sortOrder: number | null;
}

export interface DeleteModuleResponse {
  deletedCount: number;
  deletedAt: string;
}
