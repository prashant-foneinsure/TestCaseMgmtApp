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
    badgeClass: 'bg-sage-100/90 text-sage-800 ring-1 ring-inset ring-sage-600/25',
    dotClass: 'bg-sage-600',
  },
  Completed: {
    label: 'Completed',
    badgeClass: 'bg-emerald-50/90 text-emerald-800 ring-1 ring-inset ring-emerald-600/25',
    dotClass: 'bg-emerald-600',
  },
  Archived: {
    label: 'Archived',
    badgeClass: 'bg-sand-200/80 text-sand-700 ring-1 ring-inset ring-sand-500/30',
    dotClass: 'bg-sand-500',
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
    badgeClass: 'bg-sage-100/90 text-sage-800 ring-1 ring-inset ring-sage-600/25',
    dotClass: 'bg-sage-600',
    barClass: 'bg-sage-600',
    activeButtonClass:
      'bg-sage-600 text-white ring-1 ring-inset ring-sage-700 shadow-xs',
    idleButtonClass:
      'border border-sage-200 bg-sand-50 text-sage-700 hover:bg-sage-50',
  },
  Failed: {
    label: 'Failed',
    shortActionLabel: 'Fail',
    badgeClass: 'bg-terracotta-50 text-terracotta-700 ring-1 ring-inset ring-terracotta-600/25',
    dotClass: 'bg-terracotta-600',
    barClass: 'bg-terracotta-500',
    activeButtonClass: 'bg-terracotta-600 text-white ring-1 ring-inset ring-terracotta-700 shadow-xs',
    idleButtonClass: 'border border-terracotta-200 bg-sand-50 text-terracotta-700 hover:bg-terracotta-50',
  },
  Blocked: {
    label: 'Blocked',
    shortActionLabel: 'Block',
    badgeClass: 'bg-amber-50/90 text-amber-800 ring-1 ring-inset ring-amber-600/25',
    dotClass: 'bg-amber-500',
    barClass: 'bg-amber-400',
    activeButtonClass: 'bg-amber-600 text-white ring-1 ring-inset ring-amber-700 shadow-xs',
    idleButtonClass: 'border border-amber-200/80 bg-sand-50 text-amber-800 hover:bg-amber-50',
  },
  Skipped: {
    label: 'Skipped',
    shortActionLabel: 'Skip',
    badgeClass: 'bg-sand-200/90 text-sand-800 ring-1 ring-inset ring-sand-500/30',
    dotClass: 'bg-sand-600',
    barClass: 'bg-sand-500',
    activeButtonClass: 'bg-sand-800 text-white ring-1 ring-inset ring-sand-900 shadow-xs',
    idleButtonClass: 'border border-sand-350 bg-sand-50 text-sand-700 hover:bg-sand-200',
  },
  Untested: {
    label: 'Untested',
    shortActionLabel: 'Untested',
    badgeClass: 'bg-sand-100 text-sand-700 ring-1 ring-inset ring-sand-400/50',
    dotClass: 'bg-sand-500',
    barClass: 'bg-sand-300',
    activeButtonClass: 'bg-olive-850 text-white ring-1 ring-inset ring-olive-950 shadow-xs',
    idleButtonClass: 'border border-sand-350 bg-sand-50 text-sand-700 hover:bg-sand-200',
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
