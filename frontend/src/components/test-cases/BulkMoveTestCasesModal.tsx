import { AlertCircle, ArrowRightLeft, Folder, X } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { ApiError } from '../../api/client';
import { bulkMoveTestCasesApi } from '../../api/testCases';
import type { BulkMoveTestCasesResponse, ModuleTreeNodeDto } from '../../types/api';
import { flattenModuleTree } from '../../utils/moduleTree';

interface BulkMoveTestCasesModalProps {
  testCaseIds: number[];
  tree: ModuleTreeNodeDto[];
  currentModuleId: number | null;
  onClose: () => void;
  onMoved: (result: BulkMoveTestCasesResponse) => void;
}

export function BulkMoveTestCasesModal({
  testCaseIds,
  tree,
  currentModuleId,
  onClose,
  onMoved,
}: BulkMoveTestCasesModalProps) {
  const flatNodes = useMemo(() => flattenModuleTree(tree), [tree]);
  const [selectedTargetId, setSelectedTargetId] = useState<number | null>(
    () => currentModuleId ?? flatNodes[0]?.node.id ?? null,
  );
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (selectedTargetId === null) {
      setError('Please select a target module.');
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      const result = await bulkMoveTestCasesApi({
        testCaseIds,
        targetModuleId: selectedTargetId,
      });
      onMoved(result);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Failed to move selected test cases. Please try again.');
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
      aria-labelledby="bulk-move-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <ArrowRightLeft className="h-4 w-4 text-indigo-600" />
            <h2 id="bulk-move-title" className="text-sm font-semibold text-slate-900">
              Move {testCaseIds.length} Test {testCaseIds.length === 1 ? 'Case' : 'Cases'}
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
              Select Destination Module
            </div>

            {flatNodes.length === 0 ? (
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-4 text-center text-xs text-slate-500">
                No modules exist in this project.
              </div>
            ) : (
              <div className="tcm-scroll max-h-64 overflow-y-auto rounded-lg border border-slate-200 bg-white p-1.5">
                {flatNodes.map(({ node, depth }) => {
                  const isSelected = selectedTargetId === node.id;
                  const isCurrent = currentModuleId === node.id;

                  return (
                    <button
                      key={node.id}
                      type="button"
                      onClick={() => {
                        setSelectedTargetId(node.id);
                        setError(null);
                      }}
                      style={{ paddingLeft: `${depth * 16 + 10}px` }}
                      className={`mt-0.5 flex w-full items-center justify-between rounded-md py-1.5 pr-2.5 text-left text-xs transition-colors first:mt-0 ${
                        isSelected
                          ? 'bg-indigo-50 font-semibold text-indigo-800 ring-1 ring-indigo-200'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <Folder className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span className="truncate">{node.name}</span>
                      </span>
                      <span className="ml-2 flex shrink-0 items-center gap-1.5">
                        {isCurrent && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                            Current
                          </span>
                        )}
                        <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                          {node.caseCount}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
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
              disabled={isSubmitting || selectedTargetId === null}
              className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? 'Moving...' : 'Move Cases'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
