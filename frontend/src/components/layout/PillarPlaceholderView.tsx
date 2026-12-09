import {
  ArrowRight,
  Bug,
  CheckCircle2,
  Columns3,
  Filter,
  GitBranch,
  History,
  Layers,
  ListTodo,
  ListTree,
  MessageSquare,
  ShieldCheck,
  UserCheck,
  type LucideIcon,
} from 'lucide-react';
import type { ProjectDto } from '../../types/api';
import type {
  IssuesSubView,
  RequirementsSubView,
  WorkspaceRouteState,
} from '../../utils/workspaceNavigation';

interface CapabilityCard {
  title: string;
  description: string;
  icon: LucideIcon;
}

interface PlaceholderContent {
  title: string;
  sliceLabel: string;
  summary: string;
  icon: LucideIcon;
  activeFilterBadge?: string;
  secondaryAction?: {
    label: string;
    targetIssuesView: IssuesSubView;
  };
  capabilities: CapabilityCard[];
}

function getRequirementsContent(
  view: RequirementsSubView,
  projectCode: string,
): PlaceholderContent {
  if (view === 'coverage') {
    return {
      title: 'Requirements Coverage',
      sliceLabel: 'Coming in Slice 7',
      icon: ShieldCheck,
      summary: `Track live QA verification coverage for ${projectCode} requirements by aggregating linked test cases and latest test run outcomes.`,
      capabilities: [
        {
          title: 'Linked Test Case Matrix',
          description:
            'Inspect which Epics, Requirements, and Stories have explicit test-case links and which remain uncovered.',
          icon: CheckCircle2,
        },
        {
          title: 'Pass / Fail Rollups',
          description:
            'Monitor pass, fail, blocked, and untested execution status across linked test cases without duplicating suites.',
          icon: ShieldCheck,
        },
        {
          title: 'Direct Traceability',
          description:
            'Jump straight from uncovered or failing requirements to linked test cases in the Testing repository.',
          icon: GitBranch,
        },
      ],
    };
  }

  return {
    title: 'Requirement Tree',
    sliceLabel: 'Coming in Slice 7',
    icon: ListTree,
    summary: `Organize ${projectCode} product specifications in an Epic → Requirement / Story hierarchy with acceptance criteria and direct test-case links.`,
    capabilities: [
      {
        title: 'Epic → Requirement → Story Tree',
        description:
          'Dedicated Work Item hierarchy independent of QA Test Modules, supporting clean reparenting and cycle checks.',
        icon: ListTree,
      },
      {
        title: 'Acceptance Criteria & Ownership',
        description:
          'Author structured acceptance criteria, priorities, and assignees directly in a slide-over requirement drawer.',
        icon: CheckCircle2,
      },
      {
        title: 'Test Case Traceability Links',
        description:
          'Attach existing test cases from the Testing repository directly to requirements with coverage indicators.',
        icon: GitBranch,
      },
    ],
  };
}

function getIssuesContent(view: IssuesSubView, projectCode: string): PlaceholderContent {
  if (view === 'board') {
    return {
      title: 'Issues Kanban Board',
      sliceLabel: 'Coming in Slice 9',
      icon: Columns3,
      summary: `Visualize and transition ${projectCode} Epics, Requirements, Stories, Tasks, and Bugs across the fixed workflow (Backlog, ToDo, InProgress, InReview, Done).`,
      capabilities: [
        {
          title: 'Drag-and-Drop Columns',
          description:
            'Move work items seamlessly across fixed workflow columns with instant board updates and filtering.',
          icon: Columns3,
        },
        {
          title: 'Optimistic Concurrency',
          description:
            'RowVersion protection prevents overwriting simultaneous ticket updates with clear 409 conflict alerts.',
          icon: ShieldCheck,
        },
        {
          title: 'Quick Slide-Over Editing',
          description:
            'Open any board card in the right detail drawer to inspect acceptance criteria, comments, and history.',
          icon: History,
        },
      ],
    };
  }

  const filterMeta: Record<Exclude<IssuesSubView, 'board'>, { title: string; badge?: string; icon: LucideIcon }> = {
    all: {
      title: 'All Issues',
      icon: ListTodo,
    },
    bugs: {
      title: 'Bugs',
      badge: 'Quick Filter: Type = Bug',
      icon: Bug,
    },
    'my-issues': {
      title: 'My Issues',
      badge: 'Quick Filter: Assigned to Me',
      icon: UserCheck,
    },
  };

  const meta = filterMeta[view];

  return {
    title: meta.title,
    sliceLabel: 'Coming in Slice 6b',
    icon: meta.icon,
    activeFilterBadge: meta.badge,
    secondaryAction:
      view !== 'all'
        ? {
            label: 'Clear Quick Filter',
            targetIssuesView: 'all',
          }
        : undefined,
    summary: `Manage unified ${projectCode} work items (${projectCode}-123 keys across Epics, Requirements, Stories, Tasks, and Bugs) with fast filtering, inline status/assignee updates, comments, and full audit history.`,
    capabilities: [
      {
        title: `Unified ${projectCode}-123 Keys`,
        description:
          'Every Epic, Requirement, Story, Task, and Bug shares one atomic project key sequence and searchable list.',
        icon: ListTodo,
      },
      {
        title: 'Right Slide-Over Inspector',
        description:
          'Edit details, acceptance criteria, status, and priority in-place without losing list scroll position.',
        icon: MessageSquare,
      },
      {
        title: 'Discussion & Status History',
        description:
          'Collaborate with lightweight work-item comments and track every field/status transition with timestamps.',
        icon: History,
      },
    ],
  };
}

interface PillarPlaceholderViewProps {
  project: ProjectDto;
  routeState: WorkspaceRouteState;
  onOpenRepository: () => void;
  onSelectIssuesView: (view: IssuesSubView) => void;
}

/**
 * Corporate roadmap placeholder for Requirements (Slice 7) and Issues (Slices 6b & 9).
 */
export function PillarPlaceholderView({
  project,
  routeState,
  onOpenRepository,
  onSelectIssuesView,
}: PillarPlaceholderViewProps) {
  const content =
    routeState.pillar === 'requirements'
      ? getRequirementsContent(routeState.requirementsView, project.code)
      : getIssuesContent(routeState.issuesView, project.code);

  const HeaderIcon = content.icon;

  return (
    <div className="tcm-scroll min-w-0 flex-1 overflow-y-auto bg-slate-50">
      <div className="mx-auto max-w-5xl space-y-5 p-5 sm:p-6">
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-2xs">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-200/80">
                <HeaderIcon className="h-5 w-5" />
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-indigo-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-indigo-700 ring-1 ring-indigo-200/80">
                    {project.code}
                  </span>
                  <h1 className="text-base font-semibold text-slate-900">{content.title}</h1>
                  <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-amber-200/80">
                    {content.sliceLabel}
                  </span>
                  {content.activeFilterBadge && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-700 ring-1 ring-slate-200">
                      <Filter className="h-3 w-3 text-slate-500" />
                      {content.activeFilterBadge}
                    </span>
                  )}
                </div>

                <p className="mt-2 max-w-3xl text-xs leading-relaxed text-slate-600">
                  {content.summary}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {content.secondaryAction && (
                <button
                  type="button"
                  onClick={() => onSelectIssuesView(content.secondaryAction!.targetIssuesView)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <span>{content.secondaryAction.label}</span>
                </button>
              )}

              <button
                type="button"
                onClick={onOpenRepository}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-indigo-700"
              >
                <Layers className="h-3.5 w-3.5" />
                <span>Open Test Repository</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </section>

        <div className="grid gap-4 md:grid-cols-3">
          {content.capabilities.map((cap) => {
            const CardIcon = cap.icon;
            return (
              <section
                key={cap.title}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs"
              >
                <div className="mb-3 flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                  <CardIcon className="h-4 w-4 text-indigo-600" />
                </div>
                <h2 className="text-xs font-semibold text-slate-900">{cap.title}</h2>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-500">{cap.description}</p>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
