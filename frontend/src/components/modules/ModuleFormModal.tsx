import { AlertCircle, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ApiError } from '../../api/client';
import { createModuleApi, updateModuleApi } from '../../api/modules';
import type { ModuleDto, ModuleTreeNodeDto } from '../../types/api';

type ModuleFormMode =
  | { kind: 'create-root' }
  | { kind: 'create-child'; parent: ModuleTreeNodeDto }
  | { kind: 'edit'; module: ModuleTreeNodeDto };

interface ModuleFormModalProps {
  projectId: number;
  mode: ModuleFormMode;
  onClose: () => void;
  onSaved: (saved: ModuleDto) => void;
}

export function ModuleFormModal({
  projectId,
  mode,
  onClose,
  onSaved,
}: ModuleFormModalProps) {
  const isEdit = mode.kind === 'edit';
  const [name, setName] = useState(isEdit ? mode.module.name : '');
  const [description, setDescription] = useState(isEdit ? mode.module.description ?? '' : '');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const title =
    mode.kind === 'create-root'
      ? 'New Root Module'
      : mode.kind === 'create-child'
        ? 'Add Sub-module'
        : 'Rename / Edit Module';

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Module name is required.');
      return;
    }

    setIsSubmitting(true);
    try {
      let saved: ModuleDto;
      if (mode.kind === 'edit') {
        saved = await updateModuleApi(mode.module.id, {
          name: trimmedName,
          description: description.trim() ? description.trim() : null,
          sortOrder: mode.module.sortOrder,
        });
      } else {
        saved = await createModuleApi(projectId, {
          parentId: mode.kind === 'create-child' ? mode.parent.id : null,
          name: trimmedName,
          description: description.trim() ? description.trim() : null,
          sortOrder: null,
        });
      }
      onSaved(saved);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Unable to save module. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-olive-950/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="module-form-title"
    >
      <div className="w-full max-w-md rounded-xl border border-sand-300 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-sand-300 px-5 py-3.5">
          <h2 id="module-form-title" className="text-sm font-semibold text-sand-900">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-sand-600 hover:bg-sand-200 hover:text-sand-700"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-5 py-4">
          {mode.kind === 'create-child' && (
            <div className="rounded-lg border border-sand-300 bg-sand-150 px-3 py-2 text-xs text-sand-700">
              Parent module:{' '}
              <span className="font-semibold text-sand-900">{mode.parent.name}</span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label htmlFor="module-name" className="mb-1 block text-xs font-medium text-sand-800">
              Module Name
            </label>
            <input
              id="module-name"
              type="text"
              autoFocus
              required
              maxLength={200}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Document Verification"
              className="w-full rounded-lg border border-sand-350 px-3 py-2 text-sm text-sand-900 placeholder:text-sand-600 focus:border-sage-500 focus:ring-2 focus:ring-sage-500/20 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="module-desc" className="mb-1 block text-xs font-medium text-sand-800">
              Description <span className="font-normal text-sand-600">(optional)</span>
            </label>
            <textarea
              id="module-desc"
              rows={3}
              maxLength={1000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Scope or notes for this module"
              className="w-full rounded-lg border border-sand-350 px-3 py-2 text-sm text-sand-900 placeholder:text-sand-600 focus:border-sage-500 focus:ring-2 focus:ring-sage-500/20 focus:outline-none"
            />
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
              type="submit"
              disabled={isSubmitting}
              className="rounded-lg bg-sage-600 px-4 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-sage-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Module'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
