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

export type TestRunStatus = 'InProgress' | 'Completed' | 'Archived';

export type TestRunItemStatus = 'Untested' | 'Passed' | 'Failed' | 'Blocked' | 'Skipped';

export interface CreateTestRunRequest {
  name: string;
  description?: string | null;
  environment?: string | null;
  moduleIds?: number[] | null;
  testCaseIds?: number[] | null;
}

export interface UpdateTestRunRequest {
  name: string;
  description: string | null;
  environment: string | null;
  status: TestRunStatus;
}

export interface UpdateTestRunItemResultRequest {
  status: TestRunItemStatus;
  comment?: string | null;
}

export interface TestRunMetricsDto {
  total: number;
  passed: number;
  failed: number;
  blocked: number;
  skipped: number;
  untested: number;
  passRate: number;
}

export interface TestRunSummaryDto {
  id: number;
  projectId: number;
  name: string;
  description: string | null;
  environment: string | null;
  status: TestRunStatus;
  createdByUserId: number;
  createdByName: string;
  createdAt: string;
  completedAt: string | null;
  total: number;
  passed: number;
  failed: number;
  blocked: number;
  skipped: number;
  untested: number;
  passRate: number;
}

export interface TestRunStepSnapshotDto {
  stepNumber: number;
  action: string;
  testData: string | null;
  expectedResult: string;
}

export interface TestRunAttachmentDto {
  id: number;
  testRunItemId: number;
  originalFileName: string;
  contentType: string;
  sizeBytes: number;
  uploadedByUserId: number;
  uploadedByName: string;
  uploadedAt: string;
}

export interface TestRunItemDto {
  id: number;
  testRunId: number;
  testCaseId: number | null;
  modulePathSnapshot: string;
  caseKeySnapshot: string;
  titleSnapshot: string;
  preconditionsSnapshot: string | null;
  steps: TestRunStepSnapshotDto[];
  stepsJsonSnapshot: string;
  prioritySnapshot: TestCasePriority;
  status: TestRunItemStatus;
  comment: string | null;
  executedByUserId: number | null;
  executedByName: string | null;
  executedAt: string | null;
  attachments: TestRunAttachmentDto[];
}

export interface TestRunDetailDto {
  id: number;
  projectId: number;
  name: string;
  description: string | null;
  environment: string | null;
  status: TestRunStatus;
  createdByUserId: number;
  createdByName: string;
  createdAt: string;
  completedAt: string | null;
  metrics: TestRunMetricsDto;
  items: TestRunItemDto[];
}
