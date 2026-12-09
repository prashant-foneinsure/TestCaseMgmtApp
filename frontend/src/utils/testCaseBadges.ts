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
    className: 'bg-terracotta-50 text-terracotta-700 ring-1 ring-inset ring-terracotta-600/25',
    dotClass: 'bg-terracotta-600',
  },
  High: {
    label: 'High',
    className: 'bg-amber-50/90 text-amber-800 ring-1 ring-inset ring-amber-600/25',
    dotClass: 'bg-amber-500',
  },
  Medium: {
    label: 'Medium',
    className: 'bg-sand-200/90 text-sand-800 ring-1 ring-inset ring-sand-500/30',
    dotClass: 'bg-sand-600',
  },
  Low: {
    label: 'Low',
    className: 'bg-sand-100 text-sand-700 ring-1 ring-inset ring-sand-400/50',
    dotClass: 'bg-sand-500',
  },
};

export const AUTOMATION_META: Record<
  AutomationStatus,
  { label: string; className: string }
> = {
  Automated: {
    label: 'Automated',
    className: 'bg-sage-100/90 text-sage-800 ring-1 ring-inset ring-sage-600/25',
  },
  ToBeAutomated: {
    label: 'To Be Automated',
    className: 'bg-amber-50/80 text-amber-800 ring-1 ring-inset ring-amber-600/20',
  },
  Manual: {
    label: 'Manual',
    className: 'bg-sand-200/80 text-sand-700 ring-1 ring-inset ring-sand-500/30',
  },
};
