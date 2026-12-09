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
    badgeClass: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
    dotClass: 'bg-emerald-500',
    cardAccentClass: 'text-emerald-700',
  },
  Failing: {
    label: 'Failing',
    icon: AlertCircle,
    badgeClass: 'bg-red-50 text-red-700 ring-1 ring-red-200',
    dotClass: 'bg-red-500',
    cardAccentClass: 'text-red-700',
  },
  Blocked: {
    label: 'Blocked',
    icon: ShieldAlert,
    badgeClass: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200',
    dotClass: 'bg-amber-500',
    cardAccentClass: 'text-amber-700',
  },
  Partial: {
    label: 'Partial',
    icon: Clock,
    badgeClass: 'bg-sky-50 text-sky-700 ring-1 ring-sky-200',
    dotClass: 'bg-sky-500',
    cardAccentClass: 'text-sky-700',
  },
  Uncovered: {
    label: 'Uncovered',
    icon: CircleDashed,
    badgeClass: 'bg-slate-100 text-slate-600 ring-1 ring-slate-200',
    dotClass: 'bg-slate-400',
    cardAccentClass: 'text-slate-700',
  },
};

/**
 * Traceability color coding for linked test case chips and pills:
 * Passed = green, Failed = red, Blocked = amber, Skipped/Untested = slate.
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
    chipClass: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
    dotClass: 'bg-emerald-500',
  },
  Failed: {
    label: 'Failed',
    chipClass: 'bg-red-50 text-red-700 ring-1 ring-red-200',
    dotClass: 'bg-red-500',
  },
  Blocked: {
    label: 'Blocked',
    chipClass: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200',
    dotClass: 'bg-amber-500',
  },
  Skipped: {
    label: 'Skipped',
    chipClass: 'bg-slate-100 text-slate-600 ring-1 ring-slate-200',
    dotClass: 'bg-slate-400',
  },
  Untested: {
    label: 'Untested',
    chipClass: 'bg-slate-100 text-slate-600 ring-1 ring-slate-200',
    dotClass: 'bg-slate-400',
  },
};
