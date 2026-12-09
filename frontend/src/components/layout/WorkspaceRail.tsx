import {
  Bug,
  Columns3,
  Layers,
  LayoutDashboard,
  ListTodo,
  ListTree,
  PanelLeftClose,
  PanelLeftOpen,
  PlayCircle,
  ShieldCheck,
  Trash2,
  UserCheck,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  IssuesSubView,
  ProductPillar,
  RequirementsSubView,
  TestingSubView,
  WorkspaceRouteState,
} from '../../utils/workspaceNavigation';

const RAIL_STORAGE_KEY = 'tcm_workspace_rail_expanded';

interface RailItemDefinition {
  id: string;
  label: string;
  icon: LucideIcon;
  section?: 'primary' | 'quick-filter';
}

const PILLAR_ITEMS: Record<ProductPillar, RailItemDefinition[]> = {
  testing: [
    { id: 'repository', label: 'Repository', icon: Layers },
    { id: 'runs', label: 'Test Runs', icon: PlayCircle },
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'trash', label: 'Trash', icon: Trash2 },
  ],
  requirements: [
    { id: 'tree', label: 'Requirement Tree', icon: ListTree },
    { id: 'coverage', label: 'Coverage', icon: ShieldCheck },
  ],
  issues: [
    { id: 'all', label: 'All Issues', icon: ListTodo, section: 'primary' },
    { id: 'board', label: 'Board', icon: Columns3, section: 'primary' },
    { id: 'bugs', label: 'Bugs', icon: Bug, section: 'quick-filter' },
    { id: 'my-issues', label: 'My Issues', icon: UserCheck, section: 'quick-filter' },
  ],
};

const PILLAR_TITLES: Record<ProductPillar, string> = {
  testing: 'Testing',
  requirements: 'Requirements',
  issues: 'Issues',
};

interface WorkspaceRailProps {
  routeState: WorkspaceRouteState;
  onSelectTestingView: (view: TestingSubView) => void;
  onSelectRequirementsView: (view: RequirementsSubView) => void;
  onSelectIssuesView: (view: IssuesSubView) => void;
}

interface FloatingTooltipState {
  label: string;
  top: number;
}

function readInitialExpanded(): boolean {
  try {
    return window.localStorage.getItem(RAIL_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

/**
 * Level 2 collapsible left rail displaying sub-views for the active Product Pillar.
 */
export function WorkspaceRail({
  routeState,
  onSelectTestingView,
  onSelectRequirementsView,
  onSelectIssuesView,
}: WorkspaceRailProps) {
  const [isExpanded, setIsExpanded] = useState<boolean>(() => readInitialExpanded());
  const [tooltip, setTooltip] = useState<FloatingTooltipState | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(RAIL_STORAGE_KEY, String(isExpanded));
    } catch {
      // Ignore storage errors in restricted browser contexts
    }
  }, [isExpanded]);

  const items = PILLAR_ITEMS[routeState.pillar];
  const primaryItems = items.filter((item) => item.section !== 'quick-filter');
  const quickFilterItems = items.filter((item) => item.section === 'quick-filter');

  const activeItemId =
    routeState.pillar === 'testing'
      ? routeState.testingView
      : routeState.pillar === 'requirements'
        ? routeState.requirementsView
        : routeState.issuesView;

  function handleSelectItem(itemId: string) {
    setTooltip(null);
    if (routeState.pillar === 'testing') {
      onSelectTestingView(itemId as TestingSubView);
    } else if (routeState.pillar === 'requirements') {
      onSelectRequirementsView(itemId as RequirementsSubView);
    } else {
      onSelectIssuesView(itemId as IssuesSubView);
    }
  }

  function showTooltipForElement(el: HTMLElement, label: string) {
    if (isExpanded) return;
    const rect = el.getBoundingClientRect();
    setTooltip({
      label,
      top: rect.top + rect.height / 2,
    });
  }

  function renderNavButton(item: RailItemDefinition) {
    const Icon = item.icon;
    const isActive = activeItemId === item.id;

    return (
      <button
        key={item.id}
        type="button"
        onClick={() => handleSelectItem(item.id)}
        onMouseEnter={(e) => showTooltipForElement(e.currentTarget, item.label)}
        onMouseLeave={() => setTooltip(null)}
        onFocus={(e) => showTooltipForElement(e.currentTarget, item.label)}
        onBlur={() => setTooltip(null)}
        aria-label={item.label}
        aria-current={isActive ? 'page' : undefined}
        className={`flex h-9 w-full items-center rounded-lg text-xs transition-all ${
          isExpanded ? 'gap-2.5 px-2.5 justify-start' : 'justify-center px-0'
        } ${
          isActive
            ? 'bg-sage-100 font-semibold text-sage-700 ring-1 ring-inset ring-sage-200 shadow-2xs'
            : 'font-medium text-sand-700 hover:bg-sand-300/60 hover:text-sand-900'
        }`}
      >
        <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-sage-700' : 'text-sand-700'}`} />
        {isExpanded && <span className="truncate">{item.label}</span>}
      </button>
    );
  }

  return (
    <aside
      aria-label={`${PILLAR_TITLES[routeState.pillar]} navigation`}
      className={`flex shrink-0 flex-col justify-between border-r border-sand-300 bg-sand-200 transition-[width] duration-150 ease-out select-none ${
        isExpanded ? 'w-[192px]' : 'w-14'
      }`}
    >
      <div className="tcm-scroll flex-1 overflow-y-auto px-2 py-2.5">
        {isExpanded && (
          <div className="mb-1.5 px-2.5 text-[10px] font-semibold tracking-wider text-sand-600 uppercase">
            {PILLAR_TITLES[routeState.pillar]}
          </div>
        )}

        <nav className="space-y-1">{primaryItems.map((item) => renderNavButton(item))}</nav>

        {quickFilterItems.length > 0 && (
          <div className="mt-3 border-t border-sand-300 pt-3">
            {isExpanded && (
              <div className="mb-1.5 px-2.5 text-[10px] font-semibold tracking-wider text-sand-600 uppercase">
                Quick Filters
              </div>
            )}
            <nav className="space-y-1" aria-label="Issue quick filters">
              {quickFilterItems.map((item) => renderNavButton(item))}
            </nav>
          </div>
        )}
      </div>

      <div className="border-t border-sand-300 p-2">
        <button
          type="button"
          onClick={() => {
            setTooltip(null);
            setIsExpanded((prev) => !prev);
          }}
          onMouseEnter={(e) =>
            showTooltipForElement(
              e.currentTarget,
              isExpanded ? 'Collapse navigation' : 'Expand navigation',
            )
          }
          onMouseLeave={() => setTooltip(null)}
          onFocus={(e) =>
            showTooltipForElement(
              e.currentTarget,
              isExpanded ? 'Collapse navigation' : 'Expand navigation',
            )
          }
          onBlur={() => setTooltip(null)}
          aria-expanded={isExpanded}
          aria-label={isExpanded ? 'Collapse left navigation rail' : 'Expand left navigation rail'}
          className={`flex h-8 w-full items-center rounded-md text-xs font-medium text-sand-700 transition-colors hover:bg-sand-300/60 hover:text-sand-900 ${
            isExpanded ? 'gap-2 px-2.5 justify-start' : 'justify-center px-0'
          }`}
        >
          {isExpanded ? (
            <>
              <PanelLeftClose className="h-4 w-4 shrink-0" />
              <span className="truncate">Collapse</span>
            </>
          ) : (
            <PanelLeftOpen className="h-4 w-4 shrink-0" />
          )}
        </button>
      </div>

      {!isExpanded && tooltip && (
        <div
          role="tooltip"
          style={{ top: tooltip.top }}
          className="pointer-events-none fixed left-[62px] z-50 -translate-y-1/2 rounded-md bg-olive-950 px-2.5 py-1 text-[11px] font-medium whitespace-nowrap text-sand-50 shadow-md"
        >
          {tooltip.label}
        </div>
      )}
    </aside>
  );
}
