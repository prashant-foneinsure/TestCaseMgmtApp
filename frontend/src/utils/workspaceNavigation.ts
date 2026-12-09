export type ProductPillar = 'testing' | 'requirements' | 'issues';

export type TestingSubView = 'repository' | 'runs' | 'dashboard' | 'trash';

export type RequirementsSubView = 'tree' | 'coverage';

export type IssuesSubView = 'all' | 'board' | 'bugs' | 'my-issues';

export type WorkspaceTab = TestingSubView;

export type RunsBaseSegment = 'runs' | 'test-runs';

export interface WorkspaceRouteState {
  pillar: ProductPillar;
  testingView: TestingSubView;
  requirementsView: RequirementsSubView;
  issuesView: IssuesSubView;
  selectedRunId: number | null;
  selectedWorkItemId: number | null;
  runsBaseSegment: RunsBaseSegment;
}

function parsePositiveIntSegment(segment: string | undefined): number | null {
  if (!segment || !/^\d+$/.test(segment)) {
    return null;
  }
  const parsed = Number(segment);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

/**
 * Resolves the active product pillar, sub-view, and optional run/work-item ID
 * from the current router location.
 */
export function resolveWorkspaceRoute(pathname: string, search = ''): WorkspaceRouteState {
  const normalizedPath = pathname.replace(/\/+$/, '');
  const segments = normalizedPath.split('/').filter(Boolean);
  const rest = segments[0] === 'projects' && segments.length >= 2 ? segments.slice(2) : [];

  const first = rest[0]?.toLowerCase() ?? 'repository';
  const second = rest[1]?.toLowerCase();

  if (first === 'requirements') {
    const params = new URLSearchParams(search);
    const selectedWorkItemId = parsePositiveIntSegment(params.get('item') ?? undefined);

    return {
      pillar: 'requirements',
      testingView: 'repository',
      requirementsView: second === 'coverage' ? 'coverage' : 'tree',
      issuesView: 'all',
      selectedRunId: null,
      selectedWorkItemId,
      runsBaseSegment: 'runs',
    };
  }

  if (first === 'issues') {
    let issuesView: IssuesSubView = 'all';
    let selectedWorkItemId: number | null = null;

    if (second === 'board') {
      issuesView = 'board';
      const params = new URLSearchParams(search);
      selectedWorkItemId = parsePositiveIntSegment(params.get('item') ?? undefined);
    } else {
      selectedWorkItemId = parsePositiveIntSegment(rest[1]);
      const params = new URLSearchParams(search);
      if (params.get('type')?.toLowerCase() === 'bug') {
        issuesView = 'bugs';
      } else if (params.get('assignee')?.toLowerCase() === 'me') {
        issuesView = 'my-issues';
      }
    }

    return {
      pillar: 'issues',
      testingView: 'repository',
      requirementsView: 'tree',
      issuesView,
      selectedRunId: null,
      selectedWorkItemId,
      runsBaseSegment: 'runs',
    };
  }

  if (first === 'runs' || first === 'test-runs') {
    const selectedRunId = parsePositiveIntSegment(rest[1]);

    return {
      pillar: 'testing',
      testingView: 'runs',
      requirementsView: 'tree',
      issuesView: 'all',
      selectedRunId,
      selectedWorkItemId: null,
      runsBaseSegment: first === 'test-runs' ? 'test-runs' : 'runs',
    };
  }

  const testingView: TestingSubView =
    first === 'dashboard' || first === 'trash' ? first : 'repository';

  return {
    pillar: 'testing',
    testingView,
    requirementsView: 'tree',
    issuesView: 'all',
    selectedRunId: null,
    selectedWorkItemId: null,
    runsBaseSegment: 'runs',
  };
}

export function getPillarDefaultPath(projectId: number, pillar: ProductPillar): string {
  switch (pillar) {
    case 'testing':
      return `/projects/${projectId}/repository`;
    case 'requirements':
      return `/projects/${projectId}/requirements`;
    case 'issues':
      return `/projects/${projectId}/issues`;
  }
}

export function getTestingSubViewPath(
  projectId: number,
  subView: TestingSubView,
  runsBaseSegment: RunsBaseSegment = 'runs',
): string {
  if (subView === 'runs') {
    return `/projects/${projectId}/${runsBaseSegment}`;
  }
  return `/projects/${projectId}/${subView}`;
}

export function getRequirementsSubViewPath(
  projectId: number,
  subView: RequirementsSubView,
): string {
  return subView === 'coverage'
    ? `/projects/${projectId}/requirements/coverage`
    : `/projects/${projectId}/requirements`;
}

export function getRequirementsItemDrawerPath(
  projectId: number,
  subView: RequirementsSubView,
  workItemId: number,
  currentSearch = '',
): string {
  const base = getRequirementsSubViewPath(projectId, subView);
  const params = new URLSearchParams(currentSearch);
  params.set('item', String(workItemId));
  return `${base}?${params.toString()}`;
}

export function getRequirementsItemClosePath(
  projectId: number,
  subView: RequirementsSubView,
  currentSearch = '',
): string {
  const base = getRequirementsSubViewPath(projectId, subView);
  const params = new URLSearchParams(currentSearch);
  params.delete('item');
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

export function getIssuesSubViewPath(projectId: number, subView: IssuesSubView): string {
  switch (subView) {
    case 'board':
      return `/projects/${projectId}/issues/board`;
    case 'bugs':
      return `/projects/${projectId}/issues?type=Bug`;
    case 'my-issues':
      return `/projects/${projectId}/issues?assignee=me`;
    case 'all':
      return `/projects/${projectId}/issues`;
  }
}

export function getWorkItemDetailPath(
  projectId: number,
  workItemId: number,
  search = '',
): string {
  return `/projects/${projectId}/issues/${workItemId}${search}`;
}

export function getIssuesListClosePath(projectId: number, search = ''): string {
  return `/projects/${projectId}/issues${search}`;
}

export function getIssuesBoardItemDrawerPath(
  projectId: number,
  workItemId: number,
  currentSearch = '',
): string {
  const base = `/projects/${projectId}/issues/board`;
  const params = new URLSearchParams(currentSearch);
  params.set('item', String(workItemId));
  return `${base}?${params.toString()}`;
}

export function getIssuesBoardItemClosePath(projectId: number, currentSearch = ''): string {
  const base = `/projects/${projectId}/issues/board`;
  const params = new URLSearchParams(currentSearch);
  params.delete('item');
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

export function getWorkItemPermalink(projectId: number, workItemId: number): string {
  const path = `/projects/${projectId}/issues/${workItemId}`;
  return typeof window !== 'undefined' ? `${window.location.origin}${path}` : path;
}

/**
 * Computes the destination path when switching projects in the top Project Switcher
 * so the user remains on the same pillar and sub-view (safely exiting run-specific IDs).
 */
export function getProjectSwitchTargetPath(
  nextProjectId: number,
  currentPathname: string,
  currentSearch = '',
): string {
  const state = resolveWorkspaceRoute(currentPathname, currentSearch);
  switch (state.pillar) {
    case 'requirements':
      return getRequirementsSubViewPath(nextProjectId, state.requirementsView);
    case 'issues':
      return getIssuesSubViewPath(nextProjectId, state.issuesView);
    case 'testing':
      return getTestingSubViewPath(nextProjectId, state.testingView, state.runsBaseSegment);
  }
}
