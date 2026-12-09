import { ArrowUpRight } from 'lucide-react';
import type { TestRunLinkedWorkItemDto } from '../../types/api';
import {
  WORK_ITEM_PRIORITY_META,
  WORK_ITEM_STATUS_META,
  WORK_ITEM_TYPE_META,
} from '../../utils/workItemBadges';

interface LinkedBugPillProps {
  workItem: TestRunLinkedWorkItemDto;
  variant?: 'compact' | 'full';
  onOpen: (workItemId: number) => void;
}

/**
 * Clickable badge representing the work item (usually a Bug) linked to a test run item.
 */
export function LinkedBugPill({ workItem, variant = 'compact', onOpen }: LinkedBugPillProps) {
  const typeMeta = WORK_ITEM_TYPE_META[workItem.type];
  const TypeIcon = typeMeta.icon;
  const statusMeta = WORK_ITEM_STATUS_META[workItem.status];
  const isDone = workItem.status === 'Done';

  if (variant === 'compact') {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onOpen(workItem.id);
        }}
        onKeyDown={(e) => e.stopPropagation()}
        title={`${workItem.workItemKey}: ${workItem.title} (${statusMeta.label})`}
        className={`inline-flex max-w-full items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold transition-colors ${
          isDone
            ? 'bg-slate-100 text-slate-500 ring-1 ring-slate-200 hover:bg-slate-200/70'
            : 'bg-rose-50 text-rose-700 ring-1 ring-rose-200 hover:bg-rose-100'
        }`}
      >
        <TypeIcon className={`h-3 w-3 shrink-0 ${isDone ? 'text-slate-400' : typeMeta.iconClass}`} />
        <span className={`font-mono ${isDone ? 'line-through' : ''}`}>{workItem.workItemKey}</span>
        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${statusMeta.dotClass}`} />
      </button>
    );
  }

  const priorityMeta = WORK_ITEM_PRIORITY_META[workItem.priority];

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onOpen(workItem.id);
      }}
      title="Open linked work item"
      className="group flex min-w-0 flex-1 items-center justify-between gap-2 rounded-lg border border-rose-200 bg-white px-3 py-2 text-left text-xs transition-colors hover:border-rose-300 hover:bg-rose-50/40"
    >
      <div className="flex min-w-0 items-center gap-2">
        <TypeIcon className={`h-3.5 w-3.5 shrink-0 ${typeMeta.iconClass}`} />
        <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
          {workItem.workItemKey}
        </span>
        <span className="truncate font-medium text-slate-800 group-hover:text-rose-700">
          {workItem.title}
        </span>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${priorityMeta.badgeClass}`}>
          {priorityMeta.label}
        </span>
        <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${statusMeta.badgeClass}`}>
          {statusMeta.label}
        </span>
        <ArrowUpRight className="h-3.5 w-3.5 text-slate-400 group-hover:text-rose-600" />
      </div>
    </button>
  );
}
