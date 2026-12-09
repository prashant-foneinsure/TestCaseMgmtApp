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
    badgeClass: 'bg-stone-100 text-stone-800 ring-1 ring-inset ring-stone-500/25',
    iconClass: 'text-stone-700',
  },
  Requirement: {
    label: 'Requirement',
    icon: ClipboardList,
    badgeClass: 'bg-sage-100/90 text-sage-800 ring-1 ring-inset ring-sage-600/25',
    iconClass: 'text-sage-700',
  },
  Story: {
    label: 'Story',
    icon: Bookmark,
    badgeClass: 'bg-emerald-50/90 text-emerald-800 ring-1 ring-inset ring-emerald-600/25',
    iconClass: 'text-emerald-700',
  },
  Task: {
    label: 'Task',
    icon: SquareCheck,
    badgeClass: 'bg-sand-200/90 text-sand-800 ring-1 ring-inset ring-sand-500/30',
    iconClass: 'text-sand-700',
  },
  Bug: {
    label: 'Bug',
    icon: Bug,
    badgeClass: 'bg-terracotta-50 text-terracotta-700 ring-1 ring-inset ring-terracotta-600/25',
    iconClass: 'text-terracotta-600',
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
    badgeClass: 'bg-sand-200/90 text-sand-800 ring-1 ring-inset ring-sand-500/30',
    selectClass: 'border-sand-350 bg-sand-200/80 text-sand-800',
    dotClass: 'bg-sand-500',
  },
  ToDo: {
    label: 'To Do',
    badgeClass: 'bg-stone-100 text-stone-700 ring-1 ring-inset ring-stone-500/25',
    selectClass: 'border-stone-300 bg-stone-100 text-stone-700',
    dotClass: 'bg-stone-500',
  },
  InProgress: {
    label: 'In Progress',
    badgeClass: 'bg-sage-50 text-sage-700 ring-1 ring-inset ring-sage-600/25',
    selectClass: 'border-sage-200 bg-sage-50 text-sage-700',
    dotClass: 'bg-sage-600',
  },
  InReview: {
    label: 'In Review',
    badgeClass: 'bg-amber-50/90 text-amber-800 ring-1 ring-inset ring-amber-600/25',
    selectClass: 'border-amber-200 bg-amber-50 text-amber-800',
    dotClass: 'bg-amber-500',
  },
  Done: {
    label: 'Done',
    badgeClass: 'bg-sage-100/90 text-sage-800 ring-1 ring-inset ring-sage-600/25',
    selectClass: 'border-sage-200 bg-sage-100 text-sage-800',
    dotClass: 'bg-sage-700',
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
    badgeClass: 'bg-terracotta-50 text-terracotta-700 ring-1 ring-inset ring-terracotta-600/25',
    dotClass: 'bg-terracotta-600',
  },
  High: {
    label: 'High',
    badgeClass: 'bg-amber-50/90 text-amber-800 ring-1 ring-inset ring-amber-600/25',
    dotClass: 'bg-amber-500',
  },
  Medium: {
    label: 'Medium',
    badgeClass: 'bg-sand-200/90 text-sand-800 ring-1 ring-inset ring-sand-500/30',
    dotClass: 'bg-sand-600',
  },
  Low: {
    label: 'Low',
    badgeClass: 'bg-sand-100 text-sand-700 ring-1 ring-inset ring-sand-400/50',
    dotClass: 'bg-sand-500',
  },
};

export const PROJECT_ROLE_BADGE_CLASSES: Record<ProjectRole, string> = {
  Admin: 'bg-sage-100/90 text-sage-800 ring-1 ring-inset ring-sage-600/25',
  QALead: 'bg-stone-100 text-stone-800 ring-1 ring-inset ring-stone-500/25',
  Tester: 'bg-emerald-50/90 text-emerald-800 ring-1 ring-inset ring-emerald-600/25',
  Developer: 'bg-amber-50/90 text-amber-800 ring-1 ring-inset ring-amber-600/25',
  Viewer: 'bg-sand-200/80 text-sand-700 ring-1 ring-inset ring-sand-500/30',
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
