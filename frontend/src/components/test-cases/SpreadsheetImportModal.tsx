import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FolderPlus,
  Loader2,
  Upload,
  X,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { ApiError } from '../../api/client';
import {
  downloadImportTemplateApi,
  importTestCasesSpreadsheetApi,
  type SpreadsheetFormat,
} from '../../api/testCases';
import type {
  BulkCreateTestCasesResponse,
  BulkImportRowErrorDto,
  ModuleTreeNodeDto,
  ProjectDto,
} from '../../types/api';
import { flattenModuleTree } from '../../utils/moduleTree';

interface SpreadsheetImportModalProps {
  project: ProjectDto;
  tree: ModuleTreeNodeDto[];
  selectedModuleId: number | null;
  canManageModules: boolean;
  onClose: () => void;
  onImported: (result: BulkCreateTestCasesResponse) => void;
}

const MAX_FILE_BYTES = 10 * 1024 * 1024;

export function SpreadsheetImportModal({
  project,
  tree,
  selectedModuleId,
  canManageModules,
  onClose,
  onImported,
}: SpreadsheetImportModalProps) {
  const flatModules = useMemo(() => flattenModuleTree(tree), [tree]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [file, setFile] = useState<File | null>(null);
  const [defaultModuleId, setDefaultModuleId] = useState<number | ''>(
    selectedModuleId ?? flatModules[0]?.node.id ?? '',
  );
  const [createMissingModules, setCreateMissingModules] = useState(canManageModules);
  const [isDownloadingTemplate, setIsDownloadingTemplate] =
    useState<SpreadsheetFormat | null>(null);

  const [isValidating, setIsValidating] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rowErrors, setRowErrors] = useState<BulkImportRowErrorDto[]>([]);
  const [preview, setPreview] = useState<BulkCreateTestCasesResponse | null>(null);

  function handleSelectFile(nextFile: File | null) {
    setError(null);
    setRowErrors([]);
    setPreview(null);

    if (!nextFile) {
      setFile(null);
      return;
    }

    const lower = nextFile.name.toLowerCase();
    if (!lower.endsWith('.xlsx') && !lower.endsWith('.csv')) {
      setError('Only .xlsx and .csv spreadsheet files are supported.');
      setFile(null);
      return;
    }

    if (nextFile.size > MAX_FILE_BYTES) {
      setError('Uploaded spreadsheet cannot exceed 10 MB.');
      setFile(null);
      return;
    }

    setFile(nextFile);
  }

  async function handleDownloadTemplate(format: SpreadsheetFormat) {
    setError(null);
    setIsDownloadingTemplate(format);
    try {
      await downloadImportTemplateApi(project.id, format);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to download template.');
    } finally {
      setIsDownloadingTemplate(null);
    }
  }

  async function handleDryRunPreview() {
    if (!file) {
      setError('Choose a .xlsx or .csv file first.');
      return;
    }

    setError(null);
    setRowErrors([]);
    setIsValidating(true);
    try {
      const result = await importTestCasesSpreadsheetApi(project.id, file, {
        defaultModuleId: defaultModuleId === '' ? null : defaultModuleId,
        createMissingModules: canManageModules && createMissingModules,
        dryRun: true,
      });
      setPreview(result);
      setRowErrors(result.errors);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        if (err.rowErrors) setRowErrors(err.rowErrors);
      } else {
        setError('Failed to validate spreadsheet.');
      }
    } finally {
      setIsValidating(false);
    }
  }

  async function handleCommitImport() {
    if (!file) return;

    setError(null);
    setRowErrors([]);
    setIsImporting(true);
    try {
      const result = await importTestCasesSpreadsheetApi(project.id, file, {
        defaultModuleId: defaultModuleId === '' ? null : defaultModuleId,
        createMissingModules: canManageModules && createMissingModules,
        dryRun: false,
      });
      onImported(result);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        if (err.rowErrors) {
          setRowErrors(err.rowErrors);
        }
      } else {
        setError('Failed to import spreadsheet.');
      }
    } finally {
      setIsImporting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="spreadsheet-import-modal-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-indigo-600" />
            <h2
              id="spreadsheet-import-modal-title"
              className="text-sm font-semibold text-slate-900"
            >
              Import Test Cases from Spreadsheet (.xlsx / .csv)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="tcm-scroll flex-1 space-y-4 overflow-y-auto p-5 text-xs">
          {/* Template download strip */}
          <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-semibold text-slate-800">Need the spreadsheet format?</p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Supports multi-row steps (leave <code className="font-mono">Title</code> blank for
                continuation steps) and nested{' '}
                <code className="font-mono">ModulePath</code> (e.g.{' '}
                <code className="font-mono">Auth / Login</code>).
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                disabled={isDownloadingTemplate !== null}
                onClick={() => void handleDownloadTemplate('xlsx')}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                {isDownloadingTemplate === 'xlsx' ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Download className="h-3 w-3 text-indigo-600" />
                )}
                <span>.xlsx Template</span>
              </button>
              <button
                type="button"
                disabled={isDownloadingTemplate !== null}
                onClick={() => void handleDownloadTemplate('csv')}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                {isDownloadingTemplate === 'csv' ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Download className="h-3 w-3 text-indigo-600" />
                )}
                <span>.csv Template</span>
              </button>
            </div>
          </div>

          {/* File Picker */}
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.csv"
              className="hidden"
              onChange={(e) => handleSelectFile(e.target.files?.[0] ?? null)}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handleSelectFile(e.dataTransfer.files?.[0] ?? null);
              }}
              className="flex w-full flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/40 px-4 py-6 text-center transition-colors hover:border-indigo-400 hover:bg-indigo-50/30"
            >
              <Upload className="mb-2 h-6 w-6 text-indigo-500" />
              {file ? (
                <>
                  <p className="font-semibold text-slate-900">{file.name}</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {(file.size / 1024).toFixed(1)} KB — click to choose a different file
                  </p>
                </>
              ) : (
                <>
                  <p className="font-medium text-slate-800">
                    Click to select or drag & drop a spreadsheet
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Supports .xlsx and .csv up to 10 MB (max 1,000 test cases per import)
                  </p>
                </>
              )}
            </button>
          </div>

          {/* Module Mapping Options */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="import-default-module"
                className="mb-1 block font-medium text-slate-700"
              >
                Default Module (for blank ModulePath rows)
              </label>
              <select
                id="import-default-module"
                value={defaultModuleId}
                onChange={(e) => {
                  setDefaultModuleId(e.target.value ? Number(e.target.value) : '');
                  setPreview(null);
                }}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              >
                <option value="">None (require ModulePath on every row)</option>
                {flatModules.map(({ node, depth }) => (
                  <option key={node.id} value={node.id}>
                    {'— '.repeat(depth)}
                    {node.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col justify-end">
              <label
                className={`flex items-start gap-2 rounded-lg border border-slate-200 p-2.5 ${
                  canManageModules
                    ? 'cursor-pointer bg-white text-slate-700'
                    : 'cursor-not-allowed bg-slate-50 text-slate-400'
                }`}
              >
                <input
                  type="checkbox"
                  checked={canManageModules && createMissingModules}
                  disabled={!canManageModules}
                  onChange={(e) => {
                    setCreateMissingModules(e.target.checked);
                    setPreview(null);
                  }}
                  className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span className="text-[11px] leading-snug">
                  <strong className="font-medium text-slate-800">
                    Create missing modules automatically
                  </strong>
                  <span className="block text-slate-500">
                    {canManageModules
                      ? 'Auto-create nested folders from ModulePath segments.'
                      : 'Requires Project Admin or QA Lead role.'}
                  </span>
                </span>
              </label>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-red-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Dry-Run Preview Result */}
          {preview && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {preview.isValid ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <AlertCircle className="h-4 w-4 text-red-600" />
                  )}
                  <span className="font-semibold text-slate-900">
                    {preview.isValid
                      ? 'Validation Passed — Ready to Import'
                      : 'Validation Found Issues'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="rounded bg-white px-2 py-0.5 font-medium text-slate-700 ring-1 ring-slate-200">
                    Data rows: {preview.totalRows}
                  </span>
                  <span className="rounded bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700 ring-1 ring-emerald-200">
                    Valid cases: {preview.validRows}
                  </span>
                  <span className="rounded bg-indigo-50 px-2 py-0.5 font-medium text-indigo-700 ring-1 ring-indigo-200">
                    New modules: {preview.modulesToCreateCount}
                  </span>
                  {preview.errors.length > 0 && (
                    <span className="rounded bg-red-50 px-2 py-0.5 font-medium text-red-700 ring-1 ring-red-200">
                      Errors: {preview.errors.length}
                    </span>
                  )}
                </div>
              </div>

              {preview.modules.length > 0 && (
                <div className="rounded-lg border border-indigo-200/70 bg-white p-3">
                  <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-indigo-800">
                    <FolderPlus className="h-3.5 w-3.5" />
                    <span>Modules to be created ({preview.modules.length})</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {preview.modules.map((m) => (
                      <span
                        key={`${m.id}-${m.path}`}
                        className="rounded bg-indigo-50 px-2 py-0.5 font-mono text-[11px] text-indigo-700"
                      >
                        {m.path}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Row Errors Table */}
          {rowErrors.length > 0 && (
            <div className="overflow-hidden rounded-lg border border-red-200 bg-white">
              <div className="border-b border-red-100 bg-red-50 px-3.5 py-2 text-[11px] font-semibold text-red-800">
                Row Validation Errors ({rowErrors.length})
              </div>
              <div className="max-h-48 overflow-y-auto">
                <table className="w-full border-collapse text-left text-[11px]">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50 text-slate-500">
                      <th className="w-16 px-3 py-1.5 font-medium">Row</th>
                      <th className="w-32 px-3 py-1.5 font-medium">Field</th>
                      <th className="px-3 py-1.5 font-medium">Message</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rowErrors.map((err, idx) => (
                      <tr key={`${err.rowNumber}-${err.field ?? 'row'}-${idx}`}>
                        <td className="px-3 py-1.5 font-mono text-slate-700">
                          {err.rowNumber > 0 ? err.rowNumber : '—'}
                        </td>
                        <td className="px-3 py-1.5 font-mono text-slate-600">
                          {err.field || 'Row'}
                        </td>
                        <td className="px-3 py-1.5 text-red-700">{err.message}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/50 px-5 py-3 text-xs">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!file || isValidating || isImporting}
              onClick={() => void handleDryRunPreview()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-white px-3.5 py-1.5 font-medium text-indigo-700 hover:bg-indigo-50 disabled:opacity-50"
            >
              {isValidating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Validate & Preview</span>
            </button>

            <button
              type="button"
              disabled={!file || isValidating || isImporting || (preview !== null && !preview.isValid)}
              onClick={() => void handleCommitImport()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {isImporting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>
                {preview?.isValid
                  ? `Import ${preview.validRows} ${preview.validRows === 1 ? 'Case' : 'Cases'}`
                  : 'Import Spreadsheet'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
