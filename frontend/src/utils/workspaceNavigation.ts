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
  runsBaseSegment: RunsBaseSegment;
}

/**
 * Resolves the active product pillar, sub-view, and optional run execution ID
 * from the current router location.
 */
export function resolveWorkspaceRoute(pathname: string, search = ''): WorkspaceRouteState {
  const normalizedPath = pathname.replace(/\/+$/, '');
  const segments = normalizedPath.split('/').filter(Boolean);
  const rest = segments[0] === 'projects' && segments.length >= 2 ? segments.slice(2) : [];

  const first = rest[0]?.toLowerCase() ?? 'repository';
  const second = rest[1]?.toLowerCase();

  if (first === 'requirements') {
    return {
      pillar: 'requirements',
      testingView: 'repository',
      requirementsView: second === 'coverage' ? 'coverage' : 'tree',
      issuesView: 'all',
      selectedRunId: null,
      runsBaseSegment: 'runs',
    };
  }

  if (first === 'issues') {
    let issuesView: IssuesSubView = 'all';
    if (second === 'board') {
      issuesView = 'board';
    } else {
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
      runsBaseSegment: 'runs',
    };
  }

  if (first === 'runs' || first === 'test-runs') {
    const parsedRunId = rest[1] !== undefined ? Number(rest[1]) : null;
    const selectedRunId =
      parsedRunId !== null && Number.isInteger(parsedRunId) && parsedRunId > 0
        ? parsedRunId
        : null;

    return {
      pillar: 'testing',
      testingView: 'runs',
      requirementsView: 'tree',
      issuesView: 'all',
      selectedRunId,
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
