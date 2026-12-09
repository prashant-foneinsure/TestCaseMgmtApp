import type { ModuleTreeNodeDto, ProjectDto } from '../../types/api';
import { TestRunExecutionView } from './TestRunExecutionView';
import { TestRunsListView } from './TestRunsListView';

interface TestRunsWorkspaceProps {
  project: ProjectDto;
  tree: ModuleTreeNodeDto[];
  selectedRunId: number | null;
  canExecuteTestRuns: boolean;
  canDeleteTestRuns: boolean;
  canManageTestRunBugs: boolean;
  canDeleteWorkItems: boolean;
  onSelectRun: (runId: number | null) => void;
  onShowToast: (message: string, tone?: 'success' | 'warning' | 'error') => void;
}

export function TestRunsWorkspace({
  project,
  tree,
  selectedRunId,
  canExecuteTestRuns,
  canDeleteTestRuns,
  canManageTestRunBugs,
  canDeleteWorkItems,
  onSelectRun,
  onShowToast,
}: TestRunsWorkspaceProps) {
  if (selectedRunId !== null) {
    return (
      <TestRunExecutionView
        project={project}
        runId={selectedRunId}
        canExecuteTestRuns={canExecuteTestRuns}
        canDeleteTestRuns={canDeleteTestRuns}
        canManageTestRunBugs={canManageTestRunBugs}
        canDeleteWorkItems={canDeleteWorkItems}
        onBackToList={() => onSelectRun(null)}
        onShowToast={onShowToast}
      />
    );
  }

  return (
    <TestRunsListView
      project={project}
      tree={tree}
      canExecuteTestRuns={canExecuteTestRuns}
      canDeleteTestRuns={canDeleteTestRuns}
      onOpenRun={(runId) => onSelectRun(runId)}
      onShowToast={onShowToast}
    />
  );
}
