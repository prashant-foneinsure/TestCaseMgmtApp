import { Bug, Link2Off, Loader2 } from 'lucide-react';
import type { TestRunItemDto } from '../../types/api';
import { LinkedBugPill } from './LinkedBugPill';

interface RunItemBugPanelProps {
  item: TestRunItemDto;
  canManageTestRunBugs: boolean;
  isUnlinking: boolean;
  highlight: boolean;
  onOpenWorkItem: (workItemId: number) => void;
  onOpenBugModal: () => void;
  onUnlink: () => void;
}

/**
 * Bug traceability strip for the selected test run item: linked bug pill + Unlink,
 * or a one-click Create / Link Bug call-to-action for failed items (never automatic).
 */
export function RunItemBugPanel({
  item,
  canManageTestRunBugs,
  isUnlinking,
  highlight,
  onOpenWorkItem,
  onOpenBugModal,
  onUnlink,
}: RunItemBugPanelProps) {
  if (item.linkedWorkItem) {
    return (
      <div className="mt-3 space-y-1.5 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
          <Bug className="h-3.5 w-3.5 text-rose-500" />
          <span>Linked {item.linkedWorkItem.type === 'Bug' ? 'Bug' : 'Work Item'}</span>
        </div>
        <div className="flex items-center gap-2">
          <LinkedBugPill
            workItem={item.linkedWorkItem}
            variant="full"
            onOpen={onOpenWorkItem}
          />
          {canManageTestRunBugs && (
            <button
              type="button"
              disabled={isUnlinking}
              onClick={onUnlink}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-[11px] font-medium text-slate-600 hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:opacity-60"
              title="Unlink bug from this test run item"
            >
              {isUnlinking ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Link2Off className="h-3.5 w-3.5" />
              )}
              <span>Unlink</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  if (item.status !== 'Failed') {
    return null;
  }

  if (!canManageTestRunBugs) {
    return (
      <div className="mt-3 flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
        <Bug className="h-3.5 w-3.5 text-slate-400" />
        <span>No bug linked to this failure.</span>
      </div>
    );
  }

  return (
    <div
      className={`mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50/70 px-3.5 py-2.5 transition-shadow ${
        highlight ? 'animate-pulse ring-2 ring-red-300' : ''
      }`}
    >
      <div className="flex items-start gap-2 text-xs text-red-800">
        <Bug className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
        <div>
          <div className="font-semibold">This test failed.</div>
          <p className="mt-0.5 text-[11px] text-red-700">
            Log a bug or link an existing one to keep failure traceability.
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={onOpenBugModal}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-red-700"
      >
        <Bug className="h-3.5 w-3.5" />
        <span>Create / Link Bug</span>
      </button>
    </div>
  );
}
