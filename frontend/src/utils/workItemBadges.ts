import {
  Bookmark,
  Bug,
  ClipboardList,
  SquareCheck,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type {
  ProjectRole,
  WorkItemDetailDto,
  WorkItemPriority,
  WorkItemStatus,
  WorkItemSummaryDto,
  WorkItemType,
} from '../types/api';

export const WORK_ITEM_TYPE_OPTIONS: WorkItemType[] = [
  'Epic',
  'Requirement',
  'Story',
  'Task',
  'Bug',
];

export const WORK_ITEM_STATUS_OPTIONS: WorkItemStatus[] = [
  'Backlog',
  'ToDo',
  'InProgress',
  'InReview',
  'Done',
];

export const WORK_ITEM_PRIORITY_OPTIONS: WorkItemPriority[] = [
  'Critical',
  'High',
  'Medium',
  'Low',
];

export const WORK_ITEM_TYPE_META: Record<
  WorkItemType,
  {
    label: string;
    icon: LucideIcon;
    badgeClass: string;
    iconClass: string;
  }
> = {
  Epic: {
    label: 'Epic',
    icon: Zap,
    badgeClass: 'bg-violet-50 text-violet-700 ring-1 ring-violet-200',
    iconClass: 'text-violet-600',
  },
  Requirement: {
    label: 'Requirement',
    icon: ClipboardList,
    badgeClass: 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200',
    iconClass: 'text-indigo-600',
  },
  Story: {
    label: 'Story',
    icon: Bookmark,
    badgeClass: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
    iconClass: 'text-emerald-600',
  },
  Task: {
    label: 'Task',
    icon: SquareCheck,
    badgeClass: 'bg-sky-50 text-sky-700 ring-1 ring-sky-200',
    iconClass: 'text-sky-600',
  },
  Bug: {
    label: 'Bug',
    icon: Bug,
    badgeClass: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200',
    iconClass: 'text-rose-600',
  },
};

export const WORK_ITEM_STATUS_META: Record<
  WorkItemStatus,
  {
    label: string;
    badgeClass: string;
    selectClass: string;
    dotClass: string;
  }
> = {
  Backlog: {
    label: 'Backlog',
    badgeClass: 'bg-slate-100 text-slate-700 ring-1 ring-slate-200',
    selectClass: 'border-slate-200 bg-slate-100/80 text-slate-700',
    dotClass: 'bg-slate-400',
  },
  ToDo: {
    label: 'To Do',
    badgeClass: 'bg-sky-50 text-sky-700 ring-1 ring-sky-200',
    selectClass: 'border-sky-200 bg-sky-50 text-sky-700',
    dotClass: 'bg-sky-500',
  },
  InProgress: {
    label: 'In Progress',
    badgeClass: 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200',
    selectClass: 'border-indigo-200 bg-indigo-50 text-indigo-700',
    dotClass: 'bg-indigo-500',
  },
  InReview: {
    label: 'In Review',
    badgeClass: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200',
    selectClass: 'border-amber-200 bg-amber-50 text-amber-800',
    dotClass: 'bg-amber-500',
  },
  Done: {
    label: 'Done',
    badgeClass: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
    selectClass: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    dotClass: 'bg-emerald-500',
  },
};

export const WORK_ITEM_PRIORITY_META: Record<
  WorkItemPriority,
  {
    label: string;
    badgeClass: string;
    dotClass: string;
  }
> = {
  Critical: {
    label: 'Critical',
    badgeClass: 'bg-red-50 text-red-700 ring-1 ring-red-200',
    dotClass: 'bg-red-500',
  },
  High: {
    label: 'High',
    badgeClass: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200',
    dotClass: 'bg-amber-500',
  },
  Medium: {
    label: 'Medium',
    badgeClass: 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200',
    dotClass: 'bg-indigo-500',
  },
  Low: {
    label: 'Low',
    badgeClass: 'bg-slate-100 text-slate-600 ring-1 ring-slate-200',
    dotClass: 'bg-slate-400',
  },
};

export const PROJECT_ROLE_BADGE_CLASSES: Record<ProjectRole, string> = {
  Admin: 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200',
  QALead: 'bg-violet-50 text-violet-700 ring-1 ring-violet-200',
  Tester: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
  Developer: 'bg-sky-50 text-sky-700 ring-1 ring-sky-200',
  Viewer: 'bg-slate-100 text-slate-600 ring-1 ring-slate-200',
};

/**
 * Formats an ISO timestamp into a compact localized date/time string.
 */
export function formatWorkItemDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Extracts 1-2 uppercase initials from a user's display name for compact avatar pills.
 */
export function getUserInitials(fullName: string | null | undefined): string {
  if (!fullName) return '?';
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  return parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

/**
 * Patches an existing WorkItemSummaryDto row in-place from a freshly returned WorkItemDetailDto
 * (e.g., after drawer save or PATCH /status) so rowVersion and counts stay synchronized.
 */
export function summaryFromWorkItemDetail(
  existing: WorkItemSummaryDto,
  detail: WorkItemDetailDto,
): WorkItemSummaryDto {
  return {
    ...existing,
    type: detail.type,
    title: detail.title,
    status: detail.status,
    priority: detail.priority,
    parentId: detail.parentId,
    parentKey: detail.parent?.workItemKey ?? null,
    parentTitle: detail.parent?.title ?? null,
    assigneeUserId: detail.assigneeUserId,
    assigneeName: detail.assigneeName,
    childCount: detail.children.length,
    commentCount: detail.commentCount,
    linkedTestCaseCount: detail.linkedTestCaseCount,
    rowVersion: detail.rowVersion,
    updatedByUserId: detail.updatedByUserId,
    updatedAt: detail.updatedAt,
  };
}
