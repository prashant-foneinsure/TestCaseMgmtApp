import type {
  TestRunItemDto,
  TestRunItemStatus,
  TestRunMetricsDto,
  TestRunStatus,
  TestRunStepSnapshotDto,
} from '../types/api';

export const RUN_STATUS_OPTIONS: TestRunStatus[] = ['InProgress', 'Completed', 'Archived'];

export const RUN_ITEM_STATUS_OPTIONS: TestRunItemStatus[] = [
  'Passed',
  'Failed',
  'Blocked',
  'Skipped',
  'Untested',
];

export const RUN_STATUS_META: Record<
  TestRunStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  InProgress: {
    label: 'In Progress',
    badgeClass: 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200',
    dotClass: 'bg-indigo-500',
  },
  Completed: {
    label: 'Completed',
    badgeClass: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
    dotClass: 'bg-emerald-500',
  },
  Archived: {
    label: 'Archived',
    badgeClass: 'bg-slate-100 text-slate-600 ring-1 ring-slate-200',
    dotClass: 'bg-slate-400',
  },
};

export const RUN_ITEM_STATUS_META: Record<
  TestRunItemStatus,
  {
    label: string;
    shortActionLabel: string;
    badgeClass: string;
    dotClass: string;
    barClass: string;
    activeButtonClass: string;
    idleButtonClass: string;
  }
> = {
  Passed: {
    label: 'Passed',
    shortActionLabel: 'Pass',
    badgeClass: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
    dotClass: 'bg-emerald-500',
    barClass: 'bg-emerald-500',
    activeButtonClass:
      'bg-emerald-600 text-white ring-1 ring-emerald-700 shadow-xs',
    idleButtonClass:
      'border border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50',
  },
  Failed: {
    label: 'Failed',
    shortActionLabel: 'Fail',
    badgeClass: 'bg-red-50 text-red-700 ring-1 ring-red-200',
    dotClass: 'bg-red-500',
    barClass: 'bg-red-500',
    activeButtonClass: 'bg-red-600 text-white ring-1 ring-red-700 shadow-xs',
    idleButtonClass: 'border border-red-200 bg-white text-red-700 hover:bg-red-50',
  },
  Blocked: {
    label: 'Blocked',
    shortActionLabel: 'Block',
    badgeClass: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200',
    dotClass: 'bg-amber-500',
    barClass: 'bg-amber-400',
    activeButtonClass: 'bg-amber-500 text-white ring-1 ring-amber-600 shadow-xs',
    idleButtonClass: 'border border-amber-200 bg-white text-amber-800 hover:bg-amber-50',
  },
  Skipped: {
    label: 'Skipped',
    shortActionLabel: 'Skip',
    badgeClass: 'bg-sky-50 text-sky-700 ring-1 ring-sky-200',
    dotClass: 'bg-sky-500',
    barClass: 'bg-sky-400',
    activeButtonClass: 'bg-sky-600 text-white ring-1 ring-sky-700 shadow-xs',
    idleButtonClass: 'border border-sky-200 bg-white text-sky-700 hover:bg-sky-50',
  },
  Untested: {
    label: 'Untested',
    shortActionLabel: 'Untested',
    badgeClass: 'bg-slate-100 text-slate-600 ring-1 ring-slate-200',
    dotClass: 'bg-slate-400',
    barClass: 'bg-slate-200',
    activeButtonClass: 'bg-slate-700 text-white ring-1 ring-slate-800 shadow-xs',
    idleButtonClass: 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100',
  },
};

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
] as const;

export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

export function calculateRunMetrics(items: TestRunItemDto[]): TestRunMetricsDto {
  const total = items.length;
  let passed = 0;
  let failed = 0;
  let blocked = 0;
  let skipped = 0;
  let untested = 0;

  for (const item of items) {
    switch (item.status) {
      case 'Passed':
        passed += 1;
        break;
      case 'Failed':
        failed += 1;
        break;
      case 'Blocked':
        blocked += 1;
        break;
      case 'Skipped':
        skipped += 1;
        break;
      case 'Untested':
        untested += 1;
        break;
    }
  }

  const passRate = total === 0 ? 0 : Math.round((passed * 1000) / total) / 10;
  return { total, passed, failed, blocked, skipped, untested, passRate };
}

export function parseSnapshotSteps(item: TestRunItemDto): TestRunStepSnapshotDto[] {
  if (item.steps && item.steps.length > 0) {
    return [...item.steps].sort((a, b) => a.stepNumber - b.stepNumber);
  }
  if (!item.stepsJsonSnapshot) {
    return [];
  }
  try {
    const parsed = JSON.parse(item.stepsJsonSnapshot) as TestRunStepSnapshotDto[];
    if (Array.isArray(parsed)) {
      return [...parsed].sort((a, b) => a.stepNumber - b.stepNumber);
    }
  } catch {
    // Ignore malformed snapshot JSON fallback
  }
  return [];
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatRunDateTime(iso: string | null): string {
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
