import { AlertCircle, ArrowRight, Clock, Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ApiError } from '../../api/client';
import { getWorkItemHistoryApi } from '../../api/workItems';
import type { WorkItemHistoryDto, WorkItemStatus } from '../../types/api';
import {
  formatWorkItemDateTime,
  WORK_ITEM_STATUS_META,
} from '../../utils/workItemBadges';

interface WorkItemHistoryTabProps {
  workItemId: number;
  refreshKey: string;
}

const LONG_TEXT_FIELDS = new Set(['Description', 'AcceptanceCriteria']);

function formatFieldDisplayValue(fieldName: string, value: string | null): string {
  if (value === null || value.length === 0) {
    return '(none)';
  }
  if (fieldName === 'Status' && value in WORK_ITEM_STATUS_META) {
    return WORK_ITEM_STATUS_META[value as WorkItemStatus].label;
  }
  return value;
}

/**
 * Displays the newest-first field-level audit timeline for a work item.
 */
export function WorkItemHistoryTab({ workItemId, refreshKey }: WorkItemHistoryTabProps) {
  const [history, setHistory] = useState<WorkItemHistoryDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<Set<number>>(new Set());

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setError(null);

    getWorkItemHistoryApi(workItemId, controller.signal)
      .then((entries) => {
        if (!controller.signal.aborted) {
          setHistory(entries);
        }
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setError(err instanceof ApiError ? err.message : 'Unable to load status history.');
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => controller.abort();
  }, [workItemId, refreshKey]);

  function toggleExpanded(entryId: number) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(entryId)) {
        next.delete(entryId);
      } else {
        next.add(entryId);
      }
      return next;
    });
  }

  if (isLoading) {
    return (
      <div className="flex flex-1 items-center justify-center py-12 text-xs text-slate-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-indigo-600" />
        <span>Loading history...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-5">
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      </div>
    );
  }

  if (history.length === 0) {
    return (
      <div className="p-5 py-12 text-center text-xs text-slate-500">
        No history entries recorded for this work item.
      </div>
    );
  }

  return (
    <div className="tcm-scroll flex-1 overflow-y-auto p-5">
      <ol className="relative ml-2.5 space-y-4 border-l border-slate-200 pl-5">
        {history.map((entry) => {
          const hasDiffValues =
            entry.fieldName !== 'Created' &&
            (entry.oldValue !== null || entry.newValue !== null);
          const isLongField = LONG_TEXT_FIELDS.has(entry.fieldName);
          const isExpanded = expandedIds.has(entry.id);

          return (
            <li key={entry.id} className="relative">
              <span className="absolute -left-[25px] top-1 flex h-2.5 w-2.5 rounded-full border-2 border-white bg-indigo-500 ring-1 ring-indigo-200" />
              <div className="rounded-lg border border-slate-200 bg-white p-3 shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-indigo-700">
                      {entry.fieldName}
                    </span>
                    <span className="text-xs font-medium text-slate-800">
                      {entry.changedByName}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                    <Clock className="h-3 w-3" />
                    {formatWorkItemDateTime(entry.changedAt)}
                  </span>
                </div>

                <p className="mt-1.5 text-xs text-slate-700">{entry.summary}</p>

                {hasDiffValues && !isLongField && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span
                      className={`rounded px-1.5 py-0.5 ${
                        entry.oldValue
                          ? 'bg-slate-100 text-slate-600 line-through'
                          : 'bg-slate-50 text-slate-400 italic'
                      }`}
                    >
                      {formatFieldDisplayValue(entry.fieldName, entry.oldValue)}
                    </span>
                    <ArrowRight className="h-3 w-3 shrink-0 text-slate-400" />
                    <span
                      className={`rounded px-1.5 py-0.5 font-medium ${
                        entry.newValue
                          ? 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200/80'
                          : 'bg-slate-50 text-slate-400 italic'
                      }`}
                    >
                      {formatFieldDisplayValue(entry.fieldName, entry.newValue)}
                    </span>
                  </div>
                )}

                {hasDiffValues && isLongField && (
                  <div className="mt-2">
                    <button
                      type="button"
                      onClick={() => toggleExpanded(entry.id)}
                      className="text-[11px] font-medium text-indigo-600 hover:text-indigo-700 hover:underline"
                    >
                      {isExpanded ? 'Hide text changes' : 'Show text changes'}
                    </button>
                    {isExpanded && (
                      <div className="mt-2 grid gap-2 rounded-md border border-slate-200 bg-slate-50 p-2.5 text-[11px]">
                        <div>
                          <div className="mb-0.5 font-semibold text-slate-500 uppercase">
                            Previous
                          </div>
                          <pre className="max-h-28 overflow-y-auto font-sans whitespace-pre-wrap text-slate-600">
                            {entry.oldValue || '(empty)'}
                          </pre>
                        </div>
                        <div className="border-t border-slate-200 pt-2">
                          <div className="mb-0.5 font-semibold text-indigo-600 uppercase">
                            Updated
                          </div>
                          <pre className="max-h-28 overflow-y-auto font-sans whitespace-pre-wrap text-slate-800">
                            {entry.newValue || '(empty)'}
                          </pre>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
