import {
  AlertCircle,
  CheckCircle2,
  CircleDashed,
  Clock,
  ShieldAlert,
  type LucideIcon,
} from 'lucide-react';
import type { CoverageStatus, TestRunItemStatus } from '../types/api';

export const COVERAGE_STATUS_OPTIONS: CoverageStatus[] = [
  'Uncovered',
  'Failing',
  'Blocked',
  'Partial',
  'Passing',
];

export const COVERAGE_STATUS_META: Record<
  CoverageStatus,
  {
    label: string;
    icon: LucideIcon;
    badgeClass: string;
    dotClass: string;
    cardAccentClass: string;
  }
> = {
  Passing: {
    label: 'Passing',
    icon: CheckCircle2,
    badgeClass: 'bg-sage-100/90 text-sage-800 ring-1 ring-inset ring-sage-600/25',
    dotClass: 'bg-sage-600',
    cardAccentClass: 'text-sage-700',
  },
  Failing: {
    label: 'Failing',
    icon: AlertCircle,
    badgeClass: 'bg-terracotta-50 text-terracotta-700 ring-1 ring-inset ring-terracotta-600/25',
    dotClass: 'bg-terracotta-600',
    cardAccentClass: 'text-terracotta-700',
  },
  Blocked: {
    label: 'Blocked',
    icon: ShieldAlert,
    badgeClass: 'bg-amber-50/90 text-amber-800 ring-1 ring-inset ring-amber-600/25',
    dotClass: 'bg-amber-500',
    cardAccentClass: 'text-amber-700',
  },
  Partial: {
    label: 'Partial',
    icon: Clock,
    badgeClass: 'bg-stone-100 text-stone-700 ring-1 ring-inset ring-stone-500/25',
    dotClass: 'bg-stone-500',
    cardAccentClass: 'text-stone-700',
  },
  Uncovered: {
    label: 'Uncovered',
    icon: CircleDashed,
    badgeClass: 'bg-sand-200/80 text-sand-700 ring-1 ring-inset ring-sand-500/30',
    dotClass: 'bg-sand-500',
    cardAccentClass: 'text-sand-700',
  },
};

/**
 * Traceability color coding for linked test case chips and pills:
 * Passed = sage, Failed = terracotta, Blocked = amber, Skipped/Untested = sand.
 */
export const LINKED_TEST_RUN_STATUS_META: Record<
  TestRunItemStatus,
  {
    label: string;
    chipClass: string;
    dotClass: string;
  }
> = {
  Passed: {
    label: 'Passed',
    chipClass: 'bg-sage-100/90 text-sage-800 ring-1 ring-inset ring-sage-600/25',
    dotClass: 'bg-sage-600',
  },
  Failed: {
    label: 'Failed',
    chipClass: 'bg-terracotta-50 text-terracotta-700 ring-1 ring-inset ring-terracotta-600/25',
    dotClass: 'bg-terracotta-600',
  },
  Blocked: {
    label: 'Blocked',
    chipClass: 'bg-amber-50/90 text-amber-800 ring-1 ring-inset ring-amber-600/25',
    dotClass: 'bg-amber-500',
  },
  Skipped: {
    label: 'Skipped',
    chipClass: 'bg-sand-200/80 text-sand-700 ring-1 ring-inset ring-sand-500/30',
    dotClass: 'bg-sand-500',
  },
  Untested: {
    label: 'Untested',
    chipClass: 'bg-sand-200/80 text-sand-700 ring-1 ring-inset ring-sand-500/30',
    dotClass: 'bg-sand-500',
  },
};
