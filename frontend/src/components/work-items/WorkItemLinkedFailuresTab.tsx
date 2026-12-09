import {
  ArrowUpRight,
  Camera,
  MessageSquareText,
  Server,
  User,
  ZoomIn,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import type {
  WorkItemLinkedAttachmentDto,
  WorkItemLinkedRunItemDto,
} from '../../types/api';
import {
  formatBytes,
  formatRunDateTime,
  RUN_ITEM_STATUS_META,
} from '../../utils/testRunBadges';
import { AuthenticatedAttachmentImage } from '../test-runs/AuthenticatedAttachmentImage';

interface WorkItemLinkedFailuresTabProps {
  projectId: number;
  linkedRunItems: WorkItemLinkedRunItemDto[];
  onPreviewAttachment: (attachment: WorkItemLinkedAttachmentDto) => void;
}

/**
 * Displays test run failures linked to a work item (typically a Bug), along with failure
 * comments and authenticated screenshot thumbnails with click-to-enlarge preview.
 */
export function WorkItemLinkedFailuresTab({
  projectId,
  linkedRunItems,
  onPreviewAttachment,
}: WorkItemLinkedFailuresTabProps) {
  if (linkedRunItems.length === 0) {
    return (
      <div className="tcm-scroll flex-1 overflow-y-auto p-5">
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-xs text-slate-500">
          No test run executions are linked to this work item.
        </div>
      </div>
    );
  }

  return (
    <div className="tcm-scroll flex-1 space-y-3 overflow-y-auto p-5">
      <div className="text-[11px] text-slate-500">
        {linkedRunItems.length} linked test{' '}
        {linkedRunItems.length === 1 ? 'execution' : 'executions'} providing failure context and
        screenshot evidence.
      </div>

      {linkedRunItems.map((runItem) => {
        const statusMeta = RUN_ITEM_STATUS_META[runItem.status];

        return (
          <section
            key={runItem.testRunItemId}
            className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs"
          >
            {/* Run & Status Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/80 px-3.5 py-2.5">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <Link
                  to={`/projects/${projectId}/runs/${runItem.testRunId}`}
                  className="inline-flex min-w-0 items-center gap-1 text-xs font-semibold text-indigo-700 hover:text-indigo-800 hover:underline"
                  title="Open test run"
                >
                  <span className="truncate">{runItem.testRunName}</span>
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                </Link>
                {runItem.environment && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
                    <Server className="h-3 w-3 text-slate-500" />
                    {runItem.environment}
                  </span>
                )}
              </div>

              <span
                className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${statusMeta.badgeClass}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`} />
                {statusMeta.label}
              </span>
            </div>

            {/* Body */}
            <div className="space-y-3 p-3.5">
              {/* Test Case Snapshot */}
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                    {runItem.caseKeySnapshot}
                  </span>
                  <span className="text-xs font-medium text-slate-900">
                    {runItem.titleSnapshot}
                  </span>
                </div>

                {(runItem.executedByName || runItem.executedAt) && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                    <User className="h-3 w-3 shrink-0" />
                    <span>
                      Executed
                      {runItem.executedByName ? (
                        <>
                          {' '}
                          by <strong className="text-slate-700">{runItem.executedByName}</strong>
                        </>
                      ) : null}
                      {runItem.executedAt ? <> on {formatRunDateTime(runItem.executedAt)}</> : null}
                    </span>
                  </div>
                )}
              </div>

              {/* Failure Comment */}
              {runItem.comment && runItem.comment.trim() && (
                <div className="rounded-lg border border-red-100 bg-red-50/50 px-3 py-2">
                  <div className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold tracking-wide text-red-700 uppercase">
                    <MessageSquareText className="h-3 w-3" />
                    <span>Failure Notes</span>
                  </div>
                  <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-800">
                    {runItem.comment}
                  </p>
                </div>
              )}

              {/* Screenshots */}
              {runItem.attachments.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                    <Camera className="h-3.5 w-3.5 text-indigo-600" />
                    <span>Screenshots ({runItem.attachments.length})</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {runItem.attachments.map((att) => (
                      <div
                        key={att.id}
                        className="group overflow-hidden rounded-lg border border-slate-200 bg-slate-50 transition-colors hover:border-indigo-300"
                      >
                        <button
                          type="button"
                          onClick={() => onPreviewAttachment(att)}
                          className="relative block h-28 w-full overflow-hidden bg-slate-100"
                          title={`Preview ${att.originalFileName}`}
                        >
                          <AuthenticatedAttachmentImage
                            attachmentId={att.id}
                            alt={att.originalFileName}
                            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                          />
                          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-slate-900/0 opacity-0 transition-all group-hover:bg-slate-900/25 group-hover:opacity-100">
                            <span className="inline-flex items-center gap-1 rounded-full bg-slate-900/80 px-2 py-0.5 text-[10px] font-medium text-white shadow-sm">
                              <ZoomIn className="h-3 w-3" />
                              Preview
                            </span>
                          </div>
                        </button>
                        <div className="border-t border-slate-200 bg-white px-2 py-1.5">
                          <div
                            className="truncate text-[10px] font-medium text-slate-700"
                            title={att.originalFileName}
                          >
                            {att.originalFileName}
                          </div>
                          <div className="text-[9px] text-slate-400">
                            {formatBytes(att.sizeBytes)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
