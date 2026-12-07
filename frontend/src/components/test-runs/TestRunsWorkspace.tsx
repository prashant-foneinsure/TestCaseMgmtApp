import type { ModuleTreeNodeDto, ProjectDto } from '../../types/api';
import { TestRunExecutionView } from './TestRunExecutionView';
import { TestRunsListView } from './TestRunsListView';

interface TestRunsWorkspaceProps {
  project: ProjectDto;
  tree: ModuleTreeNodeDto[];
  selectedRunId: number | null;
  canExecuteTestRuns: boolean;
  canDeleteTestRuns: boolean;
  onSelectRun: (runId: number | null) => void;
  onShowToast: (message: string) => void;
}

export function TestRunsWorkspace({
  project,
  tree,
  selectedRunId,
  canExecuteTestRuns,
  canDeleteTestRuns,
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
