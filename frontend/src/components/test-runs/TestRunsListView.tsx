import {
  AlertCircle,
  Archive,
  Calendar,
  CheckCircle2,
  Loader2,
  Play,
  PlayCircle,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Server,
  Trash2,
  User,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ApiError } from '../../api/client';
import { getTestRunsApi, updateTestRunApi } from '../../api/testRuns';
import type {
  ModuleTreeNodeDto,
  ProjectDto,
  TestRunDetailDto,
  TestRunStatus,
  TestRunSummaryDto,
} from '../../types/api';
import { formatRunDateTime, RUN_STATUS_META, RUN_STATUS_OPTIONS } from '../../utils/testRunBadges';
import { CreateTestRunModal } from './CreateTestRunModal';
import { DeleteTestRunModal } from './DeleteTestRunModal';
import { RunProgressBar } from './RunProgressBar';

interface TestRunsListViewProps {
  project: ProjectDto;
  tree: ModuleTreeNodeDto[];
  canExecuteTestRuns: boolean;
  canDeleteTestRuns: boolean;
  onOpenRun: (runId: number) => void;
  onShowToast: (message: string) => void;
}

export function TestRunsListView({
  project,
  tree,
  canExecuteTestRuns,
  canDeleteTestRuns,
  onOpenRun,
  onShowToast,
}: TestRunsListViewProps) {
  const [runs, setRuns] = useState<TestRunSummaryDto[]>([]);
  const [statusFilter, setStatusFilter] = useState<TestRunStatus | ''>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingRunId, setUpdatingRunId] = useState<number | null>(null);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<TestRunSummaryDto | null>(null);

  const loadRuns = useCallback(
    async (signal?: AbortSignal) => {
      setIsLoading(true);
      setError(null);
      try {
        const data = await getTestRunsApi(project.id, statusFilter, signal);
        setRuns(data);
      } catch (err) {
        if (signal?.aborted) return;
        setError(err instanceof ApiError ? err.message : 'Unable to load test runs.');
      } finally {
        if (!signal?.aborted) {
          setIsLoading(false);
        }
      }
    },
    [project.id, statusFilter],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadRuns(controller.signal);
    return () => controller.abort();
  }, [loadRuns]);

  const filteredRuns = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();
    if (!term) return runs;
    return runs.filter(
      (r) =>
        r.name.toLowerCase().includes(term) ||
        (r.environment?.toLowerCase().includes(term) ?? false) ||
        (r.description?.toLowerCase().includes(term) ?? false) ||
        r.createdByName.toLowerCase().includes(term),
    );
  }, [runs, searchQuery]);

  async function handleStatusTransition(run: TestRunSummaryDto, nextStatus: TestRunStatus) {
    setUpdatingRunId(run.id);
    setError(null);
    try {
      const updated = await updateTestRunApi(run.id, {
        name: run.name,
        description: run.description,
        environment: run.environment,
        status: nextStatus,
      });

      setRuns((prev) => {
        if (statusFilter && updated.status !== statusFilter) {
          return prev.filter((item) => item.id !== updated.id);
        }
        return prev.map((item) => (item.id === updated.id ? updated : item));
      });

      const statusLabel = RUN_STATUS_META[nextStatus].label;
      onShowToast(`Marked "${run.name}" as ${statusLabel}.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update test run status.');
    } finally {
      setUpdatingRunId(null);
    }
  }

  function handleCreated(created: TestRunDetailDto) {
    setShowCreateModal(false);
    onShowToast(`Created test run "${created.name}" (${created.metrics.total} cases).`);
    onOpenRun(created.id);
  }

  function handleDeleted(deletedRunId: number) {
    const deleted = deleteTarget;
    setDeleteTarget(null);
    setRuns((prev) => prev.filter((r) => r.id !== deletedRunId));
    if (deleted) {
      onShowToast(`Deleted test run "${deleted.name}".`);
    }
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-slate-50">
      {/* Header Bar */}
      <div className="border-b border-slate-200 bg-white px-6 py-4">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-base font-semibold text-slate-900">Test Runs</h1>
            <p className="text-xs text-slate-500">
              Create frozen execution runs, record Pass/Fail/Blocked outcomes, and attach visual
              evidence.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadRuns()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              title="Refresh runs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>

            {canExecuteTestRuns && (
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-indigo-700"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New Test Run</span>
              </button>
            )}
          </div>
        </div>

        {/* Filter & Search Toolbar */}
        <div className="mx-auto mt-3 flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => setStatusFilter('')}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                statusFilter === ''
                  ? 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              All Runs
            </button>
            {RUN_STATUS_OPTIONS.map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  statusFilter === status
                    ? 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {RUN_STATUS_META[status].label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search runs by name, environment, owner..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto px-6 py-5">
        <div className="mx-auto max-w-6xl space-y-3">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {isLoading ? (
            <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white py-16 text-xs text-slate-500">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-indigo-600" />
              <span>Loading test runs...</span>
            </div>
          ) : filteredRuns.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <PlayCircle className="h-5 w-5" />
              </div>
              <h2 className="text-sm font-semibold text-slate-900">
                {runs.length === 0 ? 'No test runs yet' : 'No matching test runs'}
              </h2>
              <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
                {runs.length === 0
                  ? 'Create a test run from modules or selected test cases to begin executing tests and capturing screenshot evidence.'
                  : 'Try clearing your search or switching the status filter.'}
              </p>
              {runs.length === 0 && canExecuteTestRuns && (
                <button
                  type="button"
                  onClick={() => setShowCreateModal(true)}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white shadow-xs hover:bg-indigo-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>New Test Run</span>
                </button>
              )}
            </div>
          ) : (
            filteredRuns.map((run) => {
              const statusMeta = RUN_STATUS_META[run.status];
              const isBusy = updatingRunId === run.id;

              return (
                <div
                  key={run.id}
                  className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs transition-colors hover:border-slate-300"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenRun(run.id)}
                          className="text-left text-sm font-semibold text-slate-900 hover:text-indigo-600"
                        >
                          {run.name}
                        </button>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${statusMeta.badgeClass}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`} />
                          {statusMeta.label}
                        </span>
                        {run.environment && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                            <Server className="h-3 w-3 text-slate-500" />
                            {run.environment}
                          </span>
                        )}
                      </div>

                      {run.description && (
                        <p className="line-clamp-2 text-xs text-slate-600">{run.description}</p>
                      )}

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5 text-[11px] text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <User className="h-3 w-3" />
                          Created by {run.createdByName}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          {formatRunDateTime(run.createdAt)}
                        </span>
                        {run.completedAt && (
                          <span>Completed {formatRunDateTime(run.completedAt)}</span>
                        )}
                      </div>
                    </div>

                    {/* Row Actions */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenRun(run.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 ring-1 ring-indigo-200/80 hover:bg-indigo-100"
                      >
                        <Play className="h-3 w-3" />
                        <span>{run.status === 'InProgress' && canExecuteTestRuns ? 'Execute' : 'View'}</span>
                      </button>

                      {canExecuteTestRuns && run.status === 'InProgress' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleStatusTransition(run, 'Completed')}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-white px-2.5 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
                          title="Mark run as completed"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Complete</span>
                        </button>
                      )}

                      {canExecuteTestRuns && run.status === 'Completed' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleStatusTransition(run, 'InProgress')}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                          title="Reopen test run"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>Reopen</span>
                        </button>
                      )}

                      {canExecuteTestRuns && run.status !== 'Archived' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleStatusTransition(run, 'Archived')}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                          title="Archive test run (read-only)"
                        >
                          <Archive className="h-3.5 w-3.5" />
                          <span>Archive</span>
                        </button>
                      )}

                      {canDeleteTestRuns && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(run)}
                          className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                          title="Delete test run"
                          aria-label={`Delete ${run.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="mt-3 border-t border-slate-100 pt-3">
                    <RunProgressBar
                      total={run.total}
                      passed={run.passed}
                      failed={run.failed}
                      blocked={run.blocked}
                      skipped={run.skipped}
                      untested={run.untested}
                      passRate={run.passRate}
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {showCreateModal && (
        <CreateTestRunModal
          projectId={project.id}
          tree={tree}
          onClose={() => setShowCreateModal(false)}
          onCreated={handleCreated}
        />
      )}

      {deleteTarget && (
        <DeleteTestRunModal
          testRun={deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onDeleted={handleDeleted}
        />
      )}
    </div>
  );
}
