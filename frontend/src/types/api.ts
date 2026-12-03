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
  directCaseCount: number;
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
  directCaseCount: number;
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
  deletedCasesCount?: number;
}

export type TestCasePriority = 'Low' | 'Medium' | 'High' | 'Critical';

export type TestCaseType =
  | 'Functional'
  | 'Regression'
  | 'Smoke'
  | 'Security'
  | 'Performance'
  | 'Usability';

export type AutomationStatus = 'Manual' | 'Automated' | 'ToBeAutomated';

export interface TestStepRequest {
  action: string;
  testData: string | null;
  expectedResult: string;
}

export interface TestStepDto {
  id: number;
  stepNumber: number;
  action: string;
  testData: string | null;
  expectedResult: string;
}

export interface TestCaseSummaryDto {
  id: number;
  projectId: number;
  moduleId: number;
  moduleName: string;
  modulePath: string;
  caseNumber: number;
  caseKey: string;
  title: string;
  priority: TestCasePriority;
  type: TestCaseType;
  automationStatus: AutomationStatus;
  tags: string[];
  stepCount: number;
  version: number;
  rowVersion: string;
  createdByUserId: number;
  updatedByUserId: number;
  createdAt: string;
  updatedAt: string;
}

export interface TestCaseDetailDto {
  id: number;
  projectId: number;
  moduleId: number;
  moduleName: string;
  modulePath: string;
  caseNumber: number;
  caseKey: string;
  title: string;
  preconditions: string | null;
  priority: TestCasePriority;
  type: TestCaseType;
  automationStatus: AutomationStatus;
  tags: string[];
  version: number;
  rowVersion: string;
  createdByUserId: number;
  createdByName: string;
  updatedByUserId: number;
  updatedByName: string;
  createdAt: string;
  updatedAt: string;
  steps: TestStepDto[];
}

export interface CreateTestCaseRequest {
  moduleId: number;
  title: string;
  preconditions?: string | null;
  priority?: TestCasePriority | null;
  type?: TestCaseType | null;
  automationStatus?: AutomationStatus | null;
  tags?: string[] | null;
  steps?: TestStepRequest[] | null;
}

export interface UpdateTestCaseRequest {
  moduleId: number;
  title: string;
  preconditions: string | null;
  priority: TestCasePriority;
  type: TestCaseType;
  automationStatus: AutomationStatus;
  tags: string[] | null;
  steps: TestStepRequest[] | null;
  rowVersion: string;
}

export interface CloneTestCaseRequest {
  targetModuleId?: number | null;
  title?: string | null;
}

export interface BulkMoveTestCasesRequest {
  testCaseIds: number[];
  targetModuleId: number;
}

export interface BulkMoveTestCasesResponse {
  movedCount: number;
  targetModuleId: number;
}

export interface TestCaseHistoryDto {
  id: number;
  version: number;
  changedByUserId: number;
  changedByName: string;
  changedAt: string;
  summary: string;
  snapshotJson: string;
}
