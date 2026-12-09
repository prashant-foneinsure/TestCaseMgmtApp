import { ChevronsDownUp, ChevronsUpDown, FolderPlus, Loader2, Plus } from 'lucide-react';
import { useLayoutEffect, useRef } from 'react';
import type { ModuleTreeNodeDto } from '../../types/api';
import { ModuleTreeItem } from './ModuleTreeItem';

interface ModuleTreeSidebarProps {
  tree: ModuleTreeNodeDto[];
  isLoading: boolean;
  selectedModuleId: number | null;
  expandedIds: Set<number>;
  canManageModules: boolean;
  width: number;
  getSavedScrollTop?: () => number;
  onScrollTopChange?: (scrollTop: number) => void;
  onSelect: (id: number | null) => void;
  onToggleExpand: (id: number) => void;
  onExpandAll: () => void;
  onCollapseAll: () => void;
  onCreateRoot: () => void;
  onAddSubmodule: (parent: ModuleTreeNodeDto) => void;
  onRename: (node: ModuleTreeNodeDto) => void;
  onMove: (node: ModuleTreeNodeDto) => void;
  onDelete: (node: ModuleTreeNodeDto) => void;
}

export function ModuleTreeSidebar({
  tree,
  isLoading,
  selectedModuleId,
  expandedIds,
  canManageModules,
  width,
  getSavedScrollTop,
  onScrollTopChange,
  onSelect,
  onToggleExpand,
  onExpandAll,
  onCollapseAll,
  onCreateRoot,
  onAddSubmodule,
  onRename,
  onMove,
  onDelete,
}: ModuleTreeSidebarProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const hasRestoredScrollRef = useRef(false);

  useLayoutEffect(() => {
    if (isLoading || hasRestoredScrollRef.current) return;
    const saved = getSavedScrollTop?.() ?? 0;
    if (scrollContainerRef.current && saved > 0) {
      scrollContainerRef.current.scrollTop = saved;
    }
    hasRestoredScrollRef.current = true;
  }, [isLoading, getSavedScrollTop]);

  return (
    <aside
      style={{ width }}
      className="flex shrink-0 flex-col border-r border-sand-300 bg-sand-200/75 select-none"
      aria-label="Module tree"
    >
      <div className="flex items-center justify-between border-b border-sand-300 bg-sand-200 px-3 py-2.5">
        <button
          type="button"
          onClick={() => onSelect(null)}
          className={`text-xs font-semibold tracking-wider uppercase transition-colors ${
            selectedModuleId === null ? 'text-sage-700' : 'text-sand-700 hover:text-sand-900'
          }`}
        >
          Modules
        </button>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onExpandAll}
            title="Expand all"
            aria-label="Expand all modules"
            className="rounded-md p-1 text-sand-600 transition-colors hover:bg-sand-300/70 hover:text-sand-900"
          >
            <ChevronsUpDown className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onCollapseAll}
            title="Collapse all"
            aria-label="Collapse all modules"
            className="rounded-md p-1 text-sand-600 transition-colors hover:bg-sand-300/70 hover:text-sand-900"
          >
            <ChevronsDownUp className="h-3.5 w-3.5" />
          </button>
          {canManageModules && (
            <button
              type="button"
              onClick={onCreateRoot}
              className="ml-1 inline-flex items-center gap-1 rounded-md bg-sage-600 px-2 py-1 text-[11px] font-medium text-white shadow-2xs transition-colors hover:bg-sage-800"
            >
              <Plus className="h-3 w-3" />
              <span>New Module</span>
            </button>
          )}
        </div>
      </div>

      <div
        ref={scrollContainerRef}
        onScroll={(e) => onScrollTopChange?.(e.currentTarget.scrollTop)}
        className="tcm-scroll flex-1 overflow-y-auto p-2"
      >
        {isLoading ? (
          <div className="flex items-center justify-center py-10 text-xs text-sand-600">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-sage-600" />
            <span>Loading tree...</span>
          </div>
        ) : tree.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-4 py-10 text-center">
            <FolderPlus className="mb-2 h-6 w-6 text-sand-500" />
            <p className="text-xs font-medium text-sand-800">No modules yet</p>
            <p className="mt-1 text-[11px] text-sand-600">
              Create a root module to organize test cases.
            </p>
            {canManageModules && (
              <button
                type="button"
                onClick={onCreateRoot}
                className="mt-3 inline-flex items-center gap-1 rounded-md bg-sage-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-sage-800"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New Root Module</span>
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-0.5">
            {tree.map((node) => (
              <ModuleTreeItem
                key={node.id}
                node={node}
                depth={0}
                selectedModuleId={selectedModuleId}
                expandedIds={expandedIds}
                canManageModules={canManageModules}
                onSelect={onSelect}
                onToggleExpand={onToggleExpand}
                onAddSubmodule={onAddSubmodule}
                onRename={onRename}
                onMove={onMove}
                onDelete={onDelete}
              />
            ))}
          </div>
        )}
      </div>
    </aside>
  );
}
