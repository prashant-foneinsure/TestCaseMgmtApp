import type { AutomationStatus, TestCasePriority, TestCaseType } from '../types/api';

export const PRIORITY_OPTIONS: TestCasePriority[] = ['Critical', 'High', 'Medium', 'Low'];

export const TYPE_OPTIONS: TestCaseType[] = [
  'Functional',
  'Regression',
  'Smoke',
  'Security',
  'Performance',
  'Usability',
];

export const AUTOMATION_OPTIONS: AutomationStatus[] = [
  'Manual',
  'Automated',
  'ToBeAutomated',
];

export const PRIORITY_META: Record<
  TestCasePriority,
  { label: string; className: string; dotClass: string }
> = {
  Critical: {
    label: 'Critical',
    className: 'bg-red-50 text-red-700 ring-1 ring-red-200',
    dotClass: 'bg-red-500',
  },
  High: {
    label: 'High',
    className: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200',
    dotClass: 'bg-amber-500',
  },
  Medium: {
    label: 'Medium',
    className: 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200',
    dotClass: 'bg-indigo-500',
  },
  Low: {
    label: 'Low',
    className: 'bg-slate-100 text-slate-600 ring-1 ring-slate-200',
    dotClass: 'bg-slate-400',
  },
};

export const AUTOMATION_META: Record<
  AutomationStatus,
  { label: string; className: string }
> = {
  Automated: {
    label: 'Automated',
    className: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
  },
  ToBeAutomated: {
    label: 'To Be Automated',
    className: 'bg-sky-50 text-sky-700 ring-1 ring-sky-200',
  },
  Manual: {
    label: 'Manual',
    className: 'bg-slate-100 text-slate-600 ring-1 ring-slate-200',
  },
};
