import {
  Activity,
  AlertCircle,
  ArrowRight,
  Bot,
  CheckCircle2,
  FileEdit,
  FolderTree,
  Layers,
  Loader2,
  PlayCircle,
  RefreshCw,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../../api/client';
import { getProjectDashboardApi } from '../../api/dashboard';
import type {
  AutomationStatus,
  EnumCountDto,
  ProjectDashboardDto,
  ProjectDto,
  TestCasePriority,
  TestRunItemStatus,
} from '../../types/api';
import { AUTOMATION_META, PRIORITY_META } from '../../utils/testCaseBadges';
import {
  formatRunDateTime,
  RUN_ITEM_STATUS_META,
  RUN_STATUS_META,
} from '../../utils/testRunBadges';
import type { WorkspaceTab } from '../../utils/workspaceNavigation';
import { RunProgressBar } from '../test-runs/RunProgressBar';

interface ProjectDashboardViewProps {
  project: ProjectDto;
  onNavigateTab: (tab: WorkspaceTab) => void;
  onSelectRun: (runId: number) => void;
}

const TYPE_BAR_COLORS: Record<string, string> = {
  Functional: 'bg-indigo-500',
  Regression: 'bg-violet-500',
  Smoke: 'bg-emerald-500',
  Security: 'bg-rose-500',
  Performance: 'bg-amber-500',
  Usability: 'bg-sky-500',
};

const AUTOMATION_BAR_COLORS: Record<AutomationStatus, string> = {
  Automated: 'bg-emerald-500',
  ToBeAutomated: 'bg-sky-500',
  Manual: 'bg-slate-400',
};

export function ProjectDashboardView({
  project,
  onNavigateTab,
  onSelectRun,
}: ProjectDashboardViewProps) {
  const [dashboard, setDashboard] = useState<ProjectDashboardDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshNonce, setRefreshNonce] = useState(0);

  const loadDashboard = useCallback(async (signal?: AbortSignal) => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await getProjectDashboardApi(project.id, signal);
      if (signal?.aborted) return;
      setDashboard(data);
    } catch (err) {
      if (signal?.aborted) return;
      setError(err instanceof ApiError ? err.message : 'Unable to load project dashboard.');
    } finally {
      if (!signal?.aborted) {
        setIsLoading(false);
      }
    }
  }, [project.id]);

  useEffect(() => {
    const controller = new AbortController();
    void loadDashboard(controller.signal);
    return () => controller.abort();
  }, [loadDashboard, refreshNonce]);

  if (isLoading && !dashboard) {
    return (
      <div className="flex min-w-0 flex-1 items-center justify-center bg-slate-50 text-xs text-slate-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-indigo-600" />
        <span>Loading project metrics...</span>
      </div>
    );
  }

  if (error && !dashboard) {
    return (
      <div className="flex min-w-0 flex-1 items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md rounded-xl border border-red-200 bg-white p-6 text-center shadow-xs">
          <AlertCircle className="mx-auto mb-2 h-6 w-6 text-red-600" />
          <h2 className="text-sm font-semibold text-slate-900">Failed to load dashboard</h2>
          <p className="mt-1 text-xs text-slate-500">{error}</p>
          <button
            type="button"
            onClick={() => setRefreshNonce((n) => n + 1)}
            className="mt-4 rounded-md bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!dashboard) return null;

  const automatedCount =
    dashboard.casesByAutomationStatus.find((x) => x.key === 'Automated')?.count ?? 0;
  const automationPct =
    dashboard.totalTestCases > 0
      ? Math.round((automatedCount / dashboard.totalTestCases) * 1000) / 10
      : 0;

  return (
    <div className="tcm-scroll min-w-0 flex-1 overflow-y-auto bg-slate-50">
      <div className="mx-auto max-w-7xl space-y-5 p-5 sm:p-6">
        {/* Header & Quick Actions */}
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded bg-indigo-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-indigo-700 ring-1 ring-indigo-200/80">
                {dashboard.projectCode}
              </span>
              <h1 className="text-base font-semibold text-slate-900">
                {dashboard.projectName} — QA Overview
              </h1>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Suite composition, test execution health, and recent team activity.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setRefreshNonce((n) => n + 1)}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('repository')}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-indigo-300 hover:text-indigo-700"
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Open Repository</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('runs')}
              className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-indigo-700"
            >
              <PlayCircle className="h-3.5 w-3.5" />
              <span>View Test Runs</span>
            </button>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            icon={FolderTree}
            iconClass="bg-indigo-50 text-indigo-600 ring-indigo-200/70"
            label="Total Test Cases"
            value={dashboard.totalTestCases.toLocaleString()}
            subtitle={`Across ${dashboard.totalModules} active ${dashboard.totalModules === 1 ? 'module' : 'modules'}`}
          />
          <KpiCard
            icon={PlayCircle}
            iconClass="bg-sky-50 text-sky-600 ring-sky-200/70"
            label="Test Runs"
            value={dashboard.runStats.totalRuns.toLocaleString()}
            subtitle={`${dashboard.runStats.inProgressRuns} active • ${dashboard.runStats.completedRuns} completed${
              dashboard.runStats.archivedRuns > 0 ? ` • ${dashboard.runStats.archivedRuns} archived` : ''
            }`}
          />
          <KpiCard
            icon={CheckCircle2}
            iconClass="bg-emerald-50 text-emerald-600 ring-emerald-200/70"
            label="Overall Pass Rate"
            value={`${dashboard.runStats.overallPassRate.toFixed(1)}%`}
            subtitle={`${dashboard.runStats.passedItems.toLocaleString()} passed of ${dashboard.runStats.totalRunItems.toLocaleString()} run items`}
          />
          <KpiCard
            icon={Bot}
            iconClass="bg-violet-50 text-violet-600 ring-violet-200/70"
            label="Automated Coverage"
            value={`${automationPct.toFixed(1)}%`}
            subtitle={`${automatedCount.toLocaleString()} of ${dashboard.totalTestCases.toLocaleString()} cases automated`}
          />
        </div>

        {/* Cumulative Execution Summary */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Cumulative Run Execution Breakdown
              </h2>
              <p className="text-xs text-slate-500">
                Aggregated item outcomes across all active test runs in this project.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('runs')}
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-800"
            >
              <span>Manage runs</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <RunProgressBar
            total={dashboard.runStats.totalRunItems}
            passed={dashboard.runStats.passedItems}
            failed={dashboard.runStats.failedItems}
            blocked={dashboard.runStats.blockedItems}
            skipped={dashboard.runStats.skippedItems}
            untested={dashboard.runStats.untestedItems}
            passRate={dashboard.runStats.overallPassRate}
          />
        </section>

        {/* Breakdown Charts (Priority / Type / Automation) */}
        <div className="grid gap-4 lg:grid-cols-3">
          <BreakdownCard
            title="Cases by Priority"
            total={dashboard.totalTestCases}
            items={dashboard.casesByPriority}
            getLabel={(key) => PRIORITY_META[key as TestCasePriority]?.label ?? key}
            getBarClass={(key) => PRIORITY_META[key as TestCasePriority]?.dotClass ?? 'bg-slate-400'}
          />
          <BreakdownCard
            title="Cases by Type"
            total={dashboard.totalTestCases}
            items={dashboard.casesByType}
            getLabel={(key) => key}
            getBarClass={(key) => TYPE_BAR_COLORS[key] ?? 'bg-indigo-500'}
          />
          <BreakdownCard
            title="Cases by Automation Status"
            total={dashboard.totalTestCases}
            items={dashboard.casesByAutomationStatus}
            getLabel={(key) => AUTOMATION_META[key as AutomationStatus]?.label ?? key}
            getBarClass={(key) =>
              AUTOMATION_BAR_COLORS[key as AutomationStatus] ?? 'bg-slate-400'
            }
          />
        </div>

        {/* Recent Runs & Recent Activity */}
        <div className="grid gap-4 lg:grid-cols-2">
          {/* Recent Runs */}
          <section className="flex flex-col rounded-xl border border-slate-200 bg-white shadow-2xs">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Recent Test Runs</h2>
                <p className="text-[11px] text-slate-500">Latest 5 execution runs</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('runs')}
                className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-800"
              >
                <span>All runs</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {dashboard.recentRuns.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center px-5 py-10 text-center">
                <PlayCircle className="mb-2 h-6 w-6 text-slate-300" />
                <p className="text-xs font-medium text-slate-700">No test runs yet</p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Create a test run to start tracking execution pass rates.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {dashboard.recentRuns.map((run) => {
                  const statusMeta = RUN_STATUS_META[run.status];
                  return (
                    <button
                      key={run.id}
                      type="button"
                      onClick={() => onSelectRun(run.id)}
                      className="block w-full px-5 py-3.5 text-left transition-colors hover:bg-slate-50"
                    >
                      <div className="mb-2 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-xs font-semibold text-slate-900">
                              {run.name}
                            </span>
                            {run.environment && (
                              <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                                {run.environment}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            Created by {run.createdByName} • {formatRunDateTime(run.createdAt)}
                          </p>
                        </div>
                        <span
                          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${statusMeta.badgeClass}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`} />
                          {statusMeta.label}
                        </span>
                      </div>
                      <RunProgressBar
                        total={run.total}
                        passed={run.passed}
                        failed={run.failed}
                        blocked={run.blocked}
                        skipped={run.skipped}
                        untested={run.untested}
                        passRate={run.passRate}
                        compact
                      />
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Recent Activity */}
          <section className="flex flex-col rounded-xl border border-slate-200 bg-white shadow-2xs">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Recent Activity</h2>
                <p className="text-[11px] text-slate-500">
                  Latest test executions and repository updates
                </p>
              </div>
              <Activity className="h-4 w-4 text-slate-400" />
            </div>

            {dashboard.recentActivity.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center px-5 py-10 text-center">
                <Activity className="mb-2 h-6 w-6 text-slate-300" />
                <p className="text-xs font-medium text-slate-700">No recent activity</p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Case edits and test run executions will appear here.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {dashboard.recentActivity.map((item, idx) => {
                  const isExecution = item.kind === 'TestRunExecution';
                  const statusMeta = item.status
                    ? RUN_ITEM_STATUS_META[item.status as TestRunItemStatus]
                    : undefined;

                  return (
                    <li
                      key={`${item.kind}-${item.entityId}-${item.itemId ?? 'case'}-${idx}`}
                      className="flex items-start gap-3 px-5 py-3 text-xs"
                    >
                      <div
                        className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ring-1 ${
                          isExecution
                            ? 'bg-emerald-50 text-emerald-600 ring-emerald-200/80'
                            : 'bg-indigo-50 text-indigo-600 ring-indigo-200/80'
                        }`}
                      >
                        {isExecution ? (
                          <PlayCircle className="h-3.5 w-3.5" />
                        ) : (
                          <FileEdit className="h-3.5 w-3.5" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700">
                            {item.referenceKey}
                          </span>
                          {statusMeta && (
                            <span
                              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium ${statusMeta.badgeClass}`}
                            >
                              {statusMeta.label}
                            </span>
                          )}
                          <span className="truncate font-medium text-slate-900">
                            {item.title}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-600">{item.summary}</p>
                        <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-slate-400">
                          <span>
                            {item.actorName} • {formatRunDateTime(item.timestamp)}
                          </span>
                          {isExecution ? (
                            <button
                              type="button"
                              onClick={() => onSelectRun(item.entityId)}
                              className="font-medium text-indigo-600 hover:underline"
                            >
                              Open run
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onNavigateTab('repository')}
                              className="font-medium text-indigo-600 hover:underline"
                            >
                              Repository
                            </button>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

function KpiCard({
  icon: Icon,
  iconClass,
  label,
  value,
  subtitle,
}: {
  icon: typeof Layers;
  iconClass: string;
  label: string;
  value: string;
  subtitle: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-500">{label}</span>
        <div
          className={`flex h-8 w-8 items-center justify-center rounded-lg ring-1 ${iconClass}`}
        >
          <Icon className="h-4 w-4" />
        </div>
      </div>
      <div className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
        {value}
      </div>
      <p className="mt-1 text-[11px] text-slate-500">{subtitle}</p>
    </div>
  );
}

function BreakdownCard({
  title,
  total,
  items,
  getLabel,
  getBarClass,
}: {
  title: string;
  total: number;
  items: EnumCountDto[];
  getLabel: (key: string) => string;
  getBarClass: (key: string) => string;
}) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
      <h2 className="mb-3.5 text-sm font-semibold text-slate-900">{title}</h2>
      <div className="space-y-2.5">
        {items.map((entry) => {
          const pct = total > 0 ? Math.round((entry.count / total) * 1000) / 10 : 0;
          return (
            <div key={entry.key}>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700">{getLabel(entry.key)}</span>
                <span className="text-[11px] text-slate-500 tabular-nums">
                  <strong className="font-semibold text-slate-800">{entry.count}</strong> ({pct}
                  %)
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${getBarClass(entry.key)}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
