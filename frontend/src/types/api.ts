export type SystemRole = 'Admin' | 'User';

export type ProjectRole = 'Admin' | 'QALead' | 'Tester' | 'Developer' | 'Viewer';

export interface BulkImportRowErrorDto {
  rowNumber: number;
  field: string | null;
  message: string;
}

export interface ProblemDetails {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
  code?: string;
  errors?: Record<string, string[]> | BulkImportRowErrorDto[];
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

export interface UserSummaryDto {
  id: number;
  fullName: string;
  username: string;
  email?: string | null;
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
  expectedResult?: string | null;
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
  linkedWorkItem: TestRunLinkedWorkItemDto | null;
}

export interface TestRunLinkedWorkItemDto {
  id: number;
  workItemKey: string;
  type: WorkItemType;
  title: string;
  status: WorkItemStatus;
  priority: WorkItemPriority;
}

export interface BugSuggestionDto {
  id: number;
  workItemKey: string;
  title: string;
  status: WorkItemStatus;
  priority: WorkItemPriority;
  assigneeUserId: number | null;
  assigneeName: string | null;
  linkedFailureCount: number;
  isLinkedToTestCase: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateBugFromTestRunItemRequest {
  title?: string | null;
  description?: string | null;
  priority?: WorkItemPriority | null;
  assigneeUserId?: number | null;
  parentId?: number | null;
  linkToTestCase?: boolean;
}

export interface LinkTestRunItemBugRequest {
  workItemId: number;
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

export interface EnumCountDto {
  key: string;
  count: number;
}

export interface DashboardRunSummaryStatsDto {
  totalRuns: number;
  inProgressRuns: number;
  completedRuns: number;
  archivedRuns: number;
  totalRunItems: number;
  passedItems: number;
  failedItems: number;
  blockedItems: number;
  skippedItems: number;
  untestedItems: number;
  overallPassRate: number;
}

export interface DashboardActivityItemDto {
  kind: 'TestCaseChange' | 'TestRunExecution' | string;
  timestamp: string;
  actorUserId: number;
  actorName: string;
  entityId: number;
  itemId: number | null;
  referenceKey: string;
  title: string;
  summary: string;
  status: string | null;
}

export interface ProjectDashboardDto {
  projectId: number;
  projectCode: string;
  projectName: string;
  totalModules: number;
  totalTestCases: number;
  casesByPriority: EnumCountDto[];
  casesByType: EnumCountDto[];
  casesByAutomationStatus: EnumCountDto[];
  runStats: DashboardRunSummaryStatsDto;
  recentRuns: TestRunSummaryDto[];
  recentActivity: DashboardActivityItemDto[];
}

export interface DeletedProjectDto {
  id: number;
  code: string;
  name: string;
  description: string | null;
  deletedAt: string;
  createdAt: string;
}

export interface DeletedModuleDto {
  id: number;
  projectId: number;
  parentId: number | null;
  parentName: string | null;
  parentIsDeleted: boolean;
  name: string;
  description: string | null;
  deletedAt: string;
  cascadeDescendantCount: number;
  cascadeTestCaseCount: number;
}

export interface DeletedTestCaseDto {
  id: number;
  projectId: number;
  moduleId: number;
  moduleName: string;
  moduleIsDeleted: boolean;
  deletedWithModule: boolean;
  caseNumber: number;
  caseKey: string;
  title: string;
  priority: TestCasePriority;
  type: TestCaseType;
  deletedAt: string;
  updatedByUserId: number;
  updatedByName: string;
}

export interface DeletedTestRunDto {
  id: number;
  projectId: number;
  name: string;
  environment: string | null;
  status: TestRunStatus;
  createdByUserId: number;
  createdByName: string;
  createdAt: string;
  deletedAt: string;
  itemCount: number;
}

export interface ProjectTrashDto {
  modules: DeletedModuleDto[];
  testCases: DeletedTestCaseDto[];
  testRuns: DeletedTestRunDto[];
}

export interface RestoreModuleRequest {
  targetParentId?: number | null;
  moveToRoot?: boolean;
}

export interface RestoreModuleResponse {
  restoredModuleId: number;
  restoredName: string;
  restoredParentId: number | null;
  restoredModulesCount: number;
  restoredTestCasesCount: number;
}

export interface RestoreTestCaseRequest {
  targetModuleId?: number | null;
}

export interface RestoreTestCaseResponse {
  id: number;
  caseKey: string;
  moduleId: number;
  title: string;
}

export interface RestoreTestRunResponse {
  id: number;
  name: string;
  status: TestRunStatus;
}

export interface UserDetailDto {
  id: number;
  fullName: string;
  username: string;
  email?: string | null;
  systemRole: SystemRole;
  mustChangePassword: boolean;
  isActive: boolean;
  createdAt: string;
  projectCount: number;
}

export interface CreateUserRequest {
  fullName: string;
  username: string;
  email?: string | null;
  temporaryPassword: string;
  systemRole: SystemRole;
  mustChangePassword: boolean;
  isActive: boolean;
}

export interface UpdateUserRequest {
  fullName: string;
  username: string;
  email?: string | null;
  systemRole: SystemRole;
  isActive: boolean;
  mustChangePassword?: boolean | null;
}

export interface ResetUserPasswordRequest {
  newTemporaryPassword: string;
  mustChangePassword: boolean;
}

export interface ProjectMemberDto {
  userId: number;
  fullName: string;
  username: string;
  email?: string | null;
  systemRole: SystemRole;
  isActive: boolean;
  role: ProjectRole;
}

export interface UserLookupDto {
  id: number;
  fullName: string;
  username: string;
  email?: string | null;
}

export interface AddProjectMemberRequest {
  userId?: number | null;
  username?: string | null;
  email?: string | null;
  role: ProjectRole;
}

export interface UpdateProjectMemberRoleRequest {
  role: ProjectRole;
}

export interface BulkTestCaseItemRequest {
  moduleId?: number | null;
  modulePath?: string | null;
  title: string;
  preconditions?: string | null;
  priority?: TestCasePriority | null;
  type?: TestCaseType | null;
  automationStatus?: AutomationStatus | null;
  tags?: string[] | null;
  steps?: TestStepRequest[] | null;
}

export interface BulkCreateTestCasesRequest {
  items: BulkTestCaseItemRequest[];
  defaultModuleId?: number | null;
  createMissingModules?: boolean;
  dryRun?: boolean;
}

export interface BulkCreatedModuleDto {
  id: number;
  parentId: number | null;
  name: string;
  path: string;
}

export interface BulkCreateTestCasesResponse {
  dryRun: boolean;
  isValid: boolean;
  totalRows: number;
  validRows: number;
  createdCount: number;
  modulesToCreateCount: number;
  modulesCreatedCount: number;
  modules: BulkCreatedModuleDto[];
  createdCases: TestCaseSummaryDto[];
  errors: BulkImportRowErrorDto[];
}

export type WorkItemType = 'Epic' | 'Requirement' | 'Story' | 'Task' | 'Bug';

export type WorkItemStatus = 'Backlog' | 'ToDo' | 'InProgress' | 'InReview' | 'Done';

export type WorkItemPriority = 'Low' | 'Medium' | 'High' | 'Critical';

export interface WorkItemSummaryDto {
  id: number;
  projectId: number;
  workItemNumber: number;
  workItemKey: string;
  type: WorkItemType;
  title: string;
  status: WorkItemStatus;
  priority: WorkItemPriority;
  parentId: number | null;
  parentKey: string | null;
  parentTitle: string | null;
  assigneeUserId: number | null;
  assigneeName: string | null;
  childCount: number;
  commentCount: number;
  linkedTestCaseCount: number;
  rowVersion: string;
  createdByUserId: number;
  updatedByUserId: number;
  createdAt: string;
  updatedAt: string;
}

export interface WorkItemParentSummaryDto {
  id: number;
  workItemKey: string;
  title: string;
  type: WorkItemType;
  status: WorkItemStatus;
}

export interface WorkItemChildSummaryDto {
  id: number;
  workItemKey: string;
  title: string;
  type: WorkItemType;
  status: WorkItemStatus;
  priority: WorkItemPriority;
  assigneeUserId: number | null;
  assigneeName: string | null;
}

export interface WorkItemDetailDto {
  id: number;
  projectId: number;
  workItemNumber: number;
  workItemKey: string;
  type: WorkItemType;
  title: string;
  description: string | null;
  acceptanceCriteria: string | null;
  status: WorkItemStatus;
  priority: WorkItemPriority;
  parentId: number | null;
  parent: WorkItemParentSummaryDto | null;
  children: WorkItemChildSummaryDto[];
  linkedRunItems: WorkItemLinkedRunItemDto[];
  assigneeUserId: number | null;
  assigneeName: string | null;
  createdByUserId: number;
  createdByName: string;
  updatedByUserId: number;
  updatedByName: string;
  commentCount: number;
  linkedTestCaseCount: number;
  rowVersion: string;
  createdAt: string;
  updatedAt: string;
}

export interface WorkItemLinkedAttachmentDto {
  id: number;
  originalFileName: string;
  contentType: string;
  sizeBytes: number;
}

export interface WorkItemLinkedRunItemDto {
  testRunItemId: number;
  testRunId: number;
  testRunName: string;
  environment: string | null;
  caseKeySnapshot: string;
  titleSnapshot: string;
  status: TestRunItemStatus;
  comment: string | null;
  executedByName: string | null;
  executedAt: string | null;
  attachments: WorkItemLinkedAttachmentDto[];
}

export interface CreateWorkItemRequest {
  type: WorkItemType;
  title: string;
  parentId?: number | null;
  description?: string | null;
  acceptanceCriteria?: string | null;
  status?: WorkItemStatus | null;
  priority?: WorkItemPriority | null;
  assigneeUserId?: number | null;
}

export interface UpdateWorkItemRequest {
  type: WorkItemType;
  parentId: number | null;
  title: string;
  description: string | null;
  acceptanceCriteria: string | null;
  status: WorkItemStatus;
  priority: WorkItemPriority;
  assigneeUserId: number | null;
  rowVersion: string;
}

export interface UpdateWorkItemStatusRequest {
  status: WorkItemStatus;
  rowVersion: string;
}

export interface WorkItemHistoryDto {
  id: number;
  workItemId: number;
  changedByUserId: number;
  changedByName: string;
  changedAt: string;
  fieldName: string;
  oldValue: string | null;
  newValue: string | null;
  summary: string;
}

export interface WorkItemCommentDto {
  id: number;
  workItemId: number;
  authorUserId: number;
  authorName: string;
  authorUsername: string;
  body: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateWorkItemCommentRequest {
  body: string;
}

export interface UpdateWorkItemCommentRequest {
  body: string;
}

export type CoverageStatus = 'Uncovered' | 'Failing' | 'Blocked' | 'Passing' | 'Partial';

export interface LinkedTestCaseDto {
  testCaseId: number;
  caseKey: string;
  title: string;
  moduleId: number;
  modulePath: string;
  priority: TestCasePriority;
  type: TestCaseType;
  automationStatus: AutomationStatus;
  latestRunStatus: TestRunItemStatus;
  latestRunId: number | null;
  latestExecutedAt: string | null;
}

export interface LinkWorkItemTestCasesRequest {
  testCaseIds: number[];
}

export interface LinkedWorkItemDto {
  workItemId: number;
  workItemKey: string;
  type: WorkItemType;
  title: string;
  status: WorkItemStatus;
  priority: WorkItemPriority;
}

export interface RequirementTreeNodeDto {
  id: number;
  parentId: number | null;
  workItemKey: string;
  type: WorkItemType;
  title: string;
  status: WorkItemStatus;
  priority: WorkItemPriority;
  assigneeName: string | null;
  hasAcceptanceCriteria: boolean;
  linkedTestCaseCount: number;
  passedCount: number;
  failedCount: number;
  blockedCount: number;
  skippedCount: number;
  untestedCount: number;
  coverageStatus: CoverageStatus;
  childCount: number;
  children: RequirementTreeNodeDto[];
}

export interface RequirementEpicSummaryDto {
  id: number;
  workItemKey: string;
  title: string;
  status: WorkItemStatus;
}

export interface RequirementsCoverageSummaryDto {
  totalRequirements: number;
  coveredCount: number;
  uncoveredCount: number;
  coveragePercent: number;
  passingCount: number;
  failingCount: number;
  blockedCount: number;
  partialCount: number;
}

export interface RequirementCoverageItemDto {
  id: number;
  workItemKey: string;
  type: WorkItemType;
  title: string;
  status: WorkItemStatus;
  priority: WorkItemPriority;
  assigneeUserId: number | null;
  assigneeName: string | null;
  hasAcceptanceCriteria: boolean;
  parentId: number | null;
  epic: RequirementEpicSummaryDto | null;
  coverageStatus: CoverageStatus;
  linkedTestCaseCount: number;
  passedCount: number;
  failedCount: number;
  blockedCount: number;
  skippedCount: number;
  untestedCount: number;
  linkedTestCases: LinkedTestCaseDto[];
}

export interface RequirementsCoverageResponseDto {
  summary: RequirementsCoverageSummaryDto;
  items: RequirementCoverageItemDto[];
}


