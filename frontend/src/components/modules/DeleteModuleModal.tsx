import { AlertCircle, AlertTriangle, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { ApiError } from '../../api/client';
import { deleteModuleApi } from '../../api/modules';
import type { DeleteModuleResponse, ModuleTreeNodeDto } from '../../types/api';

interface DeleteModuleModalProps {
  module: ModuleTreeNodeDto;
  onClose: () => void;
  onDeleted: (result: DeleteModuleResponse) => void;
}

export function DeleteModuleModal({ module, onClose, onDeleted }: DeleteModuleModalProps) {
  const [error, setError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  async function handleDelete() {
    setError(null);
    setIsDeleting(true);
    try {
      const result = await deleteModuleApi(module.id);
      onDeleted(result);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Failed to delete module. Please try again.');
      }
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-olive-950/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-module-title"
    >
      <div className="w-full max-w-md rounded-xl border border-sand-300 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-sand-300 px-5 py-3.5">
          <div className="flex items-center gap-2 text-red-600">
            <AlertTriangle className="h-4 w-4" />
            <h2 id="delete-module-title" className="text-sm font-semibold text-sand-900">
              Delete Module Branch
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-sand-600 hover:bg-sand-200 hover:text-sand-700"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 px-5 py-4">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <p className="text-xs leading-relaxed text-sand-800">
            Are you sure you want to delete{' '}
            <span className="font-semibold text-sand-900">{module.name}</span>?
          </p>

          <div className="rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-2.5 text-xs text-amber-900">
            <strong>Warning:</strong> All nested sub-modules under this branch
            {module.caseCount > 0
              ? ` and ${module.caseCount} active test ${module.caseCount === 1 ? 'case' : 'cases'}`
              : ''}{' '}
            will also be soft-deleted together.
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-sand-200 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-sand-300 bg-white px-3.5 py-1.5 text-xs font-medium text-sand-800 hover:bg-sand-150"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isDeleting}
              onClick={handleDelete}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{isDeleting ? 'Deleting...' : 'Soft Delete Branch'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
