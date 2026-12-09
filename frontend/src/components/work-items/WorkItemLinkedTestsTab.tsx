import {
  AlertCircle,
  Info,
  Link2,
  Loader2,
  Plus,
  Unlink,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../../api/client';
import {
  getWorkItemTestCasesApi,
  unlinkWorkItemTestCaseApi,
} from '../../api/workItems';
import type { LinkedTestCaseDto, WorkItemType } from '../../types/api';
import { LINKED_TEST_RUN_STATUS_META } from '../../utils/coverageBadges';
import { PRIORITY_META } from '../../utils/testCaseBadges';
import { formatWorkItemDateTime } from '../../utils/workItemBadges';

interface WorkItemLinkedTestsTabProps {
  workItemId: number;
  workItemKey: string;
  workItemType: WorkItemType;
  canManageLinks: boolean;
  refreshNonce: number;
  onRequestOpenLinkModal: (alreadyLinkedIds: Set<number>) => void;
  onLinksSynced: (count: number) => void;
  onLinksMutated: (nextCount: number) => void;
  onShowToast: (message: string, tone?: 'success' | 'warning' | 'error') => void;
}

/**
 * Displays active test cases linked to a work item with latest run status pills and link/unlink actions.
 */
export function WorkItemLinkedTestsTab({
  workItemId,
  workItemKey,
  workItemType,
  canManageLinks,
  refreshNonce,
  onRequestOpenLinkModal,
  onLinksSynced,
  onLinksMutated,
  onShowToast,
}: WorkItemLinkedTestsTabProps) {
  const [items, setItems] = useState<LinkedTestCaseDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [unlinkingId, setUnlinkingId] = useState<number | null>(null);

  const loadLinks = useCallback(
    (signal?: AbortSignal) => {
      if (workItemType === 'Epic') {
        setItems([]);
        setIsLoading(false);
        setError(null);
        return Promise.resolve();
      }

      setIsLoading(true);
      setError(null);

      return getWorkItemTestCasesApi(workItemId, signal)
        .then((list) => {
          if (signal?.aborted) return;
          setItems(list);
          onLinksSynced(list.length);
        })
        .catch((err) => {
          if (signal?.aborted) return;
          setError(
            err instanceof ApiError ? err.message : 'Unable to load linked test cases.',
          );
        })
        .finally(() => {
          if (!signal?.aborted) {
            setIsLoading(false);
          }
        });
    },
    [workItemId, workItemType, onLinksSynced],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadLinks(controller.signal);
    return () => controller.abort();
  }, [loadLinks, refreshNonce]);

  async function handleUnlink(testCase: LinkedTestCaseDto) {
    if (!canManageLinks || unlinkingId !== null) return;

    setUnlinkingId(testCase.testCaseId);
    try {
      await unlinkWorkItemTestCaseApi(workItemId, testCase.testCaseId);
      const next = items.filter((item) => item.testCaseId !== testCase.testCaseId);
      setItems(next);
      onLinksMutated(next.length);
      onShowToast(`Unlinked ${testCase.caseKey} from ${workItemKey}.`);
    } catch (err) {
      onShowToast(
        err instanceof ApiError ? err.message : `Failed to unlink ${testCase.caseKey}.`,
        'error',
      );
    } finally {
      setUnlinkingId(null);
    }
  }

  if (workItemType === 'Epic') {
    return (
      <div className="tcm-scroll flex-1 overflow-y-auto p-5">
        <div className="flex items-start gap-3 rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 text-xs text-indigo-950">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
          <div>
            <div className="font-semibold">Epics roll up coverage automatically</div>
            <p className="mt-1 leading-relaxed text-indigo-900/80">
              Epics do not support direct test case links. Link test cases to child Requirements
              or Stories under this Epic to track aggregated execution coverage in the Requirement
              Tree.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="tcm-scroll flex-1 overflow-y-auto p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-semibold text-slate-900">
            Linked Test Cases ({items.length})
          </h3>
          <p className="text-[11px] text-slate-500">
            Traceability links with each test case&apos;s latest active execution result.
          </p>
        </div>

        {canManageLinks && (
          <button
            type="button"
            onClick={() => onRequestOpenLinkModal(new Set(items.map((i) => i.testCaseId)))}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-indigo-700"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Link Test Cases</span>
          </button>
        )}
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-12 text-xs text-slate-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-indigo-600" />
          <span>Loading linked test cases...</span>
        </div>
      ) : error ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-10 text-center">
          <Link2 className="mx-auto mb-2 h-5 w-5 text-slate-400" />
          <p className="text-xs font-medium text-slate-700">No test cases linked yet</p>
          <p className="mt-1 text-[11px] text-slate-500">
            {canManageLinks
              ? `Link existing test cases to track verification coverage for ${workItemKey}.`
              : `${workItemKey} currently has no linked test cases.`}
          </p>
          {canManageLinks && (
            <button
              type="button"
              onClick={() => onRequestOpenLinkModal(new Set())}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Link Test Cases</span>
            </button>
          )}
        </div>
      ) : (
        <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
          {items.map((tc) => {
            const priorityMeta = PRIORITY_META[tc.priority];
            const runStatusMeta = LINKED_TEST_RUN_STATUS_META[tc.latestRunStatus];
            const isBusy = unlinkingId === tc.testCaseId;

            return (
              <div
                key={tc.testCaseId}
                className="flex items-start justify-between gap-3 px-3.5 py-2.5 text-xs hover:bg-slate-50/70"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                      {tc.caseKey}
                    </span>
                    <span className="font-medium text-slate-900">{tc.title}</span>
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                    <span className="truncate">{tc.modulePath}</span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.2 text-[10px] font-medium ${priorityMeta.className}`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${priorityMeta.dotClass}`} />
                      {priorityMeta.label}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.2 text-[10px] font-medium ${runStatusMeta.chipClass}`}
                      title={
                        tc.latestExecutedAt
                          ? `Latest run execution: ${formatWorkItemDateTime(tc.latestExecutedAt)}`
                          : 'No executed run recorded yet'
                      }
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${runStatusMeta.dotClass}`} />
                      {runStatusMeta.label}
                    </span>
                  </div>
                </div>

                {canManageLinks && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleUnlink(tc)}
                    title={`Unlink ${tc.caseKey}`}
                    aria-label={`Unlink ${tc.caseKey}`}
                    className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                  >
                    {isBusy ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Unlink className="h-3 w-3" />
                    )}
                    <span>Unlink</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
