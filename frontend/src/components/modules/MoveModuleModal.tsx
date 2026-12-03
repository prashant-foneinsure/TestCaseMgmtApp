import { AlertCircle, ArrowRightLeft, Folder, Home, X } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { ApiError } from '../../api/client';
import { moveModuleApi } from '../../api/modules';
import type { ModuleDto, ModuleTreeNodeDto } from '../../types/api';
import { collectSubtreeIds, flattenModuleTree } from '../../utils/moduleTree';

interface MoveModuleModalProps {
  module: ModuleTreeNodeDto;
  tree: ModuleTreeNodeDto[];
  onClose: () => void;
  onMoved: (moved: ModuleDto) => void;
}

export function MoveModuleModal({ module, tree, onClose, onMoved }: MoveModuleModalProps) {
  const [selectedParentId, setSelectedParentId] = useState<number | null>(module.parentId);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const flatNodes = useMemo(() => flattenModuleTree(tree), [tree]);
  const subtreeIds = useMemo(() => collectSubtreeIds(module), [module]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      const moved = await moveModuleApi(module.id, {
        newParentId: selectedParentId,
        sortOrder: null,
      });
      onMoved(moved);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Failed to move module. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="move-module-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <ArrowRightLeft className="h-4 w-4 text-indigo-600" />
            <h2 id="move-module-title" className="text-sm font-semibold text-slate-900">
              Move Module
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-5 py-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
            Moving: <span className="font-semibold text-slate-900">{module.name}</span>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <div className="mb-1.5 text-xs font-medium text-slate-700">
              Select Target Parent Location
            </div>

            <div className="tcm-scroll max-h-64 overflow-y-auto rounded-lg border border-slate-200 bg-white p-1.5">
              <button
                type="button"
                onClick={() => {
                  setSelectedParentId(null);
                  setError(null);
                }}
                className={`flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-xs transition-colors ${
                  selectedParentId === null
                    ? 'bg-indigo-50 font-semibold text-indigo-800 ring-1 ring-indigo-200'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Home className="h-3.5 w-3.5 text-slate-500" />
                  <span>(Root — Top Level)</span>
                </span>
                {module.parentId === null && (
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                    Current
                  </span>
                )}
              </button>

              {flatNodes.map(({ node, depth }) => {
                const isSelected = selectedParentId === node.id;
                const isCurrentParent = module.parentId === node.id;
                const isSelf = node.id === module.id;
                const isDescendant = !isSelf && subtreeIds.has(node.id);

                return (
                  <button
                    key={node.id}
                    type="button"
                    onClick={() => {
                      setSelectedParentId(node.id);
                      setError(null);
                    }}
                    style={{ paddingLeft: `${depth * 16 + 10}px` }}
                    className={`mt-0.5 flex w-full items-center justify-between rounded-md py-1.5 pr-2.5 text-left text-xs transition-colors ${
                      isSelected
                        ? 'bg-indigo-50 font-semibold text-indigo-800 ring-1 ring-indigo-200'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <Folder className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span className="truncate">{node.name}</span>
                    </span>
                    <span className="ml-2 flex shrink-0 items-center gap-1">
                      {isCurrentParent && (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                          Current
                        </span>
                      )}
                      {isSelf && (
                        <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">
                          Self
                        </span>
                      )}
                      {isDescendant && (
                        <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">
                          Descendant
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? 'Moving...' : 'Move Here'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
