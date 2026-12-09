import {
  ArrowRightLeft,
  GitBranch,
  Link2,
  Loader2,
  MessageSquare,
} from 'lucide-react';
import { useEffect, useRef, useState, type DragEvent } from 'react';
import type { WorkItemStatus, WorkItemSummaryDto } from '../../types/api';
import {
  getUserInitials,
  WORK_ITEM_PRIORITY_META,
  WORK_ITEM_STATUS_META,
  WORK_ITEM_STATUS_OPTIONS,
  WORK_ITEM_TYPE_META,
} from '../../utils/workItemBadges';

interface KanbanCardProps {
  item: WorkItemSummaryDto;
  canEditWorkItems: boolean;
  isSelected: boolean;
  isDragging: boolean;
  isMoving: boolean;
  onOpen: (workItemId: number) => void;
  onDragStart: (e: DragEvent<HTMLDivElement>, item: WorkItemSummaryDto) => void;
  onDragEnd: () => void;
  onMoveStatus: (item: WorkItemSummaryDto, nextStatus: WorkItemStatus) => void;
}

/**
 * Compact, high-density Kanban card with drag-and-drop support and an accessible quick-move menu.
 */
export function KanbanCard({
  item,
  canEditWorkItems,
  isSelected,
  isDragging,
  isMoving,
  onOpen,
  onDragStart,
  onDragEnd,
  onMoveStatus,
}: KanbanCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const typeMeta = WORK_ITEM_TYPE_META[item.type];
  const TypeIcon = typeMeta.icon;
  const priorityMeta = WORK_ITEM_PRIORITY_META[item.priority];

  useEffect(() => {
    if (!menuOpen) return;

    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  const targetStatuses = WORK_ITEM_STATUS_OPTIONS.filter((s) => s !== item.status);

  return (
    <div
      role="button"
      tabIndex={0}
      draggable={canEditWorkItems && !isMoving}
      onDragStart={(e) => {
        if (!canEditWorkItems || isMoving) {
          e.preventDefault();
          return;
        }
        setMenuOpen(false);
        onDragStart(e, item);
      }}
      onDragEnd={onDragEnd}
      onClick={() => onOpen(item.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(item.id);
        }
      }}
      aria-label={`${item.workItemKey} ${item.title}`}
      className={`group relative flex flex-col gap-2 rounded-lg border bg-white p-2.5 text-left shadow-xs transition select-none focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
        canEditWorkItems && !isMoving ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
      } ${
        isSelected
          ? 'border-indigo-400 bg-indigo-50/30 ring-2 ring-indigo-500/80'
          : 'border-slate-200 hover:border-slate-300 hover:shadow-sm'
      } ${isDragging ? 'opacity-45 ring-2 ring-indigo-300' : ''} ${
        isMoving ? 'pointer-events-none opacity-75' : ''
      }`}
    >
      {/* Top row: Type + Key + Quick-move menu */}
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex min-w-0 items-center gap-1.5">
          <span
            title={typeMeta.label}
            className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded ${typeMeta.badgeClass}`}
          >
            <TypeIcon className="h-3 w-3" />
          </span>
          <span className="truncate font-mono text-[11px] font-semibold text-slate-600">
            {item.workItemKey}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {isMoving && (
            <Loader2
              className="h-3.5 w-3.5 animate-spin text-indigo-500"
              aria-label="Updating status"
            />
          )}

          {canEditWorkItems && !isMoving && (
            <div
              ref={menuRef}
              className="relative"
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                title="Move to status"
                aria-label={`Move ${item.workItemKey} to another status`}
                aria-expanded={menuOpen}
                className={`inline-flex h-6 w-6 items-center justify-center rounded text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus:opacity-100 focus:outline-none focus:ring-1 focus:ring-indigo-500 ${
                  menuOpen ? 'bg-slate-100 text-slate-700 opacity-100' : 'opacity-0 group-hover:opacity-100'
                }`}
              >
                <ArrowRightLeft className="h-3.5 w-3.5" />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  aria-label="Move to column"
                  className="absolute right-0 top-7 z-30 w-40 rounded-lg border border-slate-200 bg-white py-1 shadow-lg"
                >
                  <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Move to
                  </div>
                  {targetStatuses.map((statusOption) => {
                    const meta = WORK_ITEM_STATUS_META[statusOption];
                    return (
                      <button
                        key={statusOption}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          onMoveStatus(item, statusOption);
                        }}
                        className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                      >
                        <span className={`h-2 w-2 shrink-0 rounded-full ${meta.dotClass}`} />
                        <span>{meta.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Title (2-line clamp) */}
      <p className="line-clamp-2 text-[13px] font-medium leading-snug text-slate-900">
        {item.title}
      </p>

      {/* Optional parent key pill */}
      {item.parentKey && (
        <div>
          <span
            title={item.parentTitle ? `${item.parentKey}: ${item.parentTitle}` : item.parentKey}
            className="inline-flex max-w-full items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-600 ring-1 ring-slate-200/80"
          >
            <GitBranch className="h-2.5 w-2.5 shrink-0 text-slate-400" />
            <span className="truncate">{item.parentKey}</span>
          </span>
        </div>
      )}

      {/* Footer row: Priority, counts, and Assignee */}
      <div className="mt-0.5 flex items-center justify-between gap-2 pt-1">
        <div className="flex min-w-0 items-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold ${priorityMeta.badgeClass}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${priorityMeta.dotClass}`} />
            {priorityMeta.label}
          </span>

          {item.linkedTestCaseCount > 0 && (
            <span
              title={`${item.linkedTestCaseCount} linked test case${
                item.linkedTestCaseCount === 1 ? '' : 's'
              }`}
              className="inline-flex items-center gap-0.5 text-[11px] font-medium text-slate-500"
            >
              <Link2 className="h-3 w-3 text-slate-400" />
              {item.linkedTestCaseCount}
            </span>
          )}

          {item.childCount > 0 && (
            <span
              title={`${item.childCount} child item${item.childCount === 1 ? '' : 's'}`}
              className="inline-flex items-center gap-0.5 text-[11px] font-medium text-slate-500"
            >
              <GitBranch className="h-3 w-3 text-slate-400" />
              {item.childCount}
            </span>
          )}

          {item.commentCount > 0 && (
            <span
              title={`${item.commentCount} comment${item.commentCount === 1 ? '' : 's'}`}
              className="inline-flex items-center gap-0.5 text-[11px] font-medium text-slate-500"
            >
              <MessageSquare className="h-3 w-3 text-slate-400" />
              {item.commentCount}
            </span>
          )}
        </div>

        {/* Assignee */}
        {item.assigneeName ? (
          <span
            title={`Assigned to ${item.assigneeName}`}
            className="inline-flex h-5 shrink-0 items-center gap-1 rounded-full bg-slate-100 pl-0.5 pr-1.5 text-[10px] font-medium text-slate-700 ring-1 ring-slate-200/80"
          >
            <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-indigo-100 text-[9px] font-semibold text-indigo-700">
              {getUserInitials(item.assigneeName)}
            </span>
            <span className="max-w-[76px] truncate">{item.assigneeName.split(' ')[0]}</span>
          </span>
        ) : (
          <span
            title="Unassigned"
            className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-dashed border-slate-300 text-[9px] font-medium text-slate-400"
          >
            —
          </span>
        )}
      </div>
    </div>
  );
}
