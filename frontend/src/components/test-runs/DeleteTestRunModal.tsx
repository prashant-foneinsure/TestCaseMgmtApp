import { AlertCircle, AlertTriangle, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { ApiError } from '../../api/client';
import { deleteTestRunApi } from '../../api/testRuns';

interface DeleteTestRunModalProps {
  testRun: {
    id: number;
    name: string;
    total: number;
  };
  onClose: () => void;
  onDeleted: (deletedRunId: number) => void;
}

export function DeleteTestRunModal({
  testRun,
  onClose,
  onDeleted,
}: DeleteTestRunModalProps) {
  const [error, setError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  async function handleDelete() {
    setError(null);
    setIsDeleting(true);
    try {
      await deleteTestRunApi(testRun.id);
      onDeleted(testRun.id);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Failed to delete test run. Please try again.');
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
      aria-labelledby="delete-run-title"
    >
      <div className="w-full max-w-md rounded-xl border border-sand-300 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-sand-300 px-5 py-3.5">
          <div className="flex items-center gap-2 text-red-600">
            <AlertTriangle className="h-4 w-4" />
            <h2 id="delete-run-title" className="text-sm font-semibold text-sand-900">
              Delete Test Run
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
            <span className="font-semibold text-sand-900">{testRun.name}</span>?
          </p>

          <p className="text-[11px] text-sand-700">
            This test run ({testRun.total} {testRun.total === 1 ? 'case' : 'cases'}) will be
            soft-deleted and hidden from active test runs.
          </p>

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
              <span>{isDeleting ? 'Deleting...' : 'Delete Test Run'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
