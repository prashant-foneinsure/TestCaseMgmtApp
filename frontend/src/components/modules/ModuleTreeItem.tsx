import {
  ArrowRightLeft,
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ModuleTreeNodeDto } from '../../types/api';

interface ModuleTreeItemProps {
  node: ModuleTreeNodeDto;
  depth: number;
  selectedModuleId: number | null;
  expandedIds: Set<number>;
  canManageModules: boolean;
  onSelect: (id: number) => void;
  onToggleExpand: (id: number) => void;
  onAddSubmodule: (parent: ModuleTreeNodeDto) => void;
  onRename: (node: ModuleTreeNodeDto) => void;
  onMove: (node: ModuleTreeNodeDto) => void;
  onDelete: (node: ModuleTreeNodeDto) => void;
}

export function ModuleTreeItem({
  node,
  depth,
  selectedModuleId,
  expandedIds,
  canManageModules,
  onSelect,
  onToggleExpand,
  onAddSubmodule,
  onRename,
  onMove,
  onDelete,
}: ModuleTreeItemProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const hasChildren = node.children.length > 0;
  const isExpanded = expandedIds.has(node.id);
  const isSelected = selectedModuleId === node.id;

  useEffect(() => {
    if (!menuOpen) return;
    function handleOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  return (
    <div>
      <div
        style={{ paddingLeft: `${depth * 14 + 8}px` }}
        className={`group relative flex items-center justify-between rounded-lg py-1 pr-1.5 text-xs transition-colors ${
          isSelected
            ? 'bg-sage-100 font-medium text-sage-800 ring-1 ring-inset ring-sage-200'
            : 'text-sand-800 hover:bg-sand-300/60'
        }`}
      >
        <div className="flex min-w-0 flex-1 items-center gap-1">
          {hasChildren ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleExpand(node.id);
              }}
              className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-sand-600 hover:bg-sand-300/70 hover:text-sand-900"
              aria-label={isExpanded ? `Collapse ${node.name}` : `Expand ${node.name}`}
            >
              {isExpanded ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
            </button>
          ) : (
            <span className="inline-block h-5 w-5 shrink-0" />
          )}

          <button
            type="button"
            onClick={() => onSelect(node.id)}
            title={node.name}
            className="flex min-w-0 flex-1 items-center gap-1.5 py-0.5 text-left"
          >
            {hasChildren && isExpanded ? (
              <FolderOpen
                className={`h-3.5 w-3.5 shrink-0 ${
                  isSelected ? 'text-sage-700' : 'text-sand-600'
                }`}
              />
            ) : (
              <Folder
                className={`h-3.5 w-3.5 shrink-0 ${
                  isSelected ? 'text-sage-700' : 'text-sand-600'
                }`}
              />
            )}
            <span className="truncate">{node.name}</span>
          </button>
        </div>

        <div className="ml-1 flex shrink-0 items-center gap-0.5">
          {canManageModules && (
            <div
              className={`flex items-center gap-0.5 ${
                menuOpen || isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
              } transition-opacity`}
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onAddSubmodule(node);
                }}
                title="Add Sub-module"
                aria-label={`Add sub-module under ${node.name}`}
                className="flex h-5 w-5 items-center justify-center rounded text-sand-700 hover:bg-sand-300/70 hover:text-sage-700"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>

              <div className="relative" ref={menuRef}>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setMenuOpen((prev) => !prev);
                  }}
                  title="Module actions"
                  aria-label={`Actions for ${node.name}`}
                  aria-expanded={menuOpen}
                  className="flex h-5 w-5 items-center justify-center rounded text-sand-700 hover:bg-sand-300/70 hover:text-sand-900"
                >
                  <MoreHorizontal className="h-3.5 w-3.5" />
                </button>

                {menuOpen && (
                  <div className="absolute right-0 z-30 mt-1 w-44 rounded-lg border border-sand-300 bg-sand-50 py-1 shadow-lg">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setMenuOpen(false);
                        onRename(node);
                      }}
                      className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-sand-800 hover:bg-sand-100"
                    >
                      <Pencil className="h-3.5 w-3.5 text-sand-600" />
                      <span>Rename</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setMenuOpen(false);
                        onAddSubmodule(node);
                      }}
                      className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-sand-800 hover:bg-sand-100"
                    >
                      <Plus className="h-3.5 w-3.5 text-sand-600" />
                      <span>Add Sub-module</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setMenuOpen(false);
                        onMove(node);
                      }}
                      className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-sand-800 hover:bg-sand-100"
                    >
                      <ArrowRightLeft className="h-3.5 w-3.5 text-sand-600" />
                      <span>Move</span>
                    </button>
                    <div className="my-1 border-t border-sand-200" />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setMenuOpen(false);
                        onDelete(node);
                      }}
                      className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-terracotta-700 hover:bg-terracotta-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          <span
            className={`ml-0.5 inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-medium ${
              isSelected
                ? 'bg-sage-200/70 text-sage-800'
                : 'bg-sand-300/70 text-sand-700'
            }`}
            title={
              node.directCaseCount !== node.caseCount
                ? `${node.caseCount} total ${node.caseCount === 1 ? 'case' : 'cases'} (${node.directCaseCount} direct)`
                : `${node.caseCount} ${node.caseCount === 1 ? 'case' : 'cases'}`
            }
          >
            {node.caseCount}
          </span>
        </div>
      </div>

      {hasChildren && isExpanded && (
        <div
          style={{ marginLeft: `${depth * 14 + 17}px` }}
          className="border-l border-sand-300 pl-0.5"
        >
          {node.children.map((child) => (
            <ModuleTreeItem
              key={child.id}
              node={child}
              depth={depth + 1}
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
  );
}
