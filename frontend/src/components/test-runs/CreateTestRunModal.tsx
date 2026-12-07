import {
  AlertCircle,
  CheckSquare,
  FolderTree,
  ListChecks,
  Loader2,
  PlayCircle,
  Search,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ApiError } from '../../api/client';
import { getTestCasesApi } from '../../api/testCases';
import { createTestRunApi } from '../../api/testRuns';
import type {
  ModuleTreeNodeDto,
  TestCaseSummaryDto,
  TestRunDetailDto,
} from '../../types/api';
import { collectSubtreeIds, flattenModuleTree } from '../../utils/moduleTree';
import { PRIORITY_META } from '../../utils/testCaseBadges';

interface CreateTestRunModalProps {
  projectId: number;
  tree: ModuleTreeNodeDto[];
  onClose: () => void;
  onCreated: (created: TestRunDetailDto) => void;
}

type SelectionTab = 'modules' | 'cases';

const ENVIRONMENT_PRESETS = ['QA', 'Staging', 'UAT', 'Production'];

export function CreateTestRunModal({
  projectId,
  tree,
  onClose,
  onCreated,
}: CreateTestRunModalProps) {
  const [name, setName] = useState('');
  const [environment, setEnvironment] = useState('');
  const [description, setDescription] = useState('');
  const [activeSelectionTab, setActiveSelectionTab] = useState<SelectionTab>('modules');
  const [includeChildModules, setIncludeChildModules] = useState(true);

  const [selectedModuleIds, setSelectedModuleIds] = useState<Set<number>>(new Set());
  const [selectedCaseIds, setSelectedCaseIds] = useState<Set<number>>(new Set());

  const [allCases, setAllCases] = useState<TestCaseSummaryDto[]>([]);
  const [isLoadingCases, setIsLoadingCases] = useState(true);
  const [casesError, setCasesError] = useState<string | null>(null);
  const [caseSearch, setCaseSearch] = useState('');
  const [moduleSearch, setModuleSearch] = useState('');

  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setIsLoadingCases(true);
    setCasesError(null);

    getTestCasesApi(projectId, {}, controller.signal)
      .then((data) => {
        setAllCases(data);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setCasesError(err instanceof ApiError ? err.message : 'Failed to load test cases.');
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoadingCases(false);
        }
      });

    return () => controller.abort();
  }, [projectId]);

  const flatModules = useMemo(() => flattenModuleTree(tree), [tree]);

  const filteredModules = useMemo(() => {
    const term = moduleSearch.trim().toLowerCase();
    if (!term) return flatModules;
    return flatModules.filter(({ node }) => node.name.toLowerCase().includes(term));
  }, [flatModules, moduleSearch]);

  const filteredCases = useMemo(() => {
    const term = caseSearch.trim().toLowerCase();
    if (!term) return allCases;
    return allCases.filter(
      (tc) =>
        tc.caseKey.toLowerCase().includes(term) ||
        tc.title.toLowerCase().includes(term) ||
        tc.modulePath.toLowerCase().includes(term),
    );
  }, [allCases, caseSearch]);

  const expandedModuleIdSet = useMemo(() => {
    if (!includeChildModules) {
      return selectedModuleIds;
    }
    const expanded = new Set<number>();
    const byId = new Map(flatModules.map((entry) => [entry.node.id, entry.node]));
    for (const moduleId of selectedModuleIds) {
      const node = byId.get(moduleId);
      if (node) {
        for (const id of collectSubtreeIds(node)) {
          expanded.add(id);
        }
      } else {
        expanded.add(moduleId);
      }
    }
    return expanded;
  }, [flatModules, includeChildModules, selectedModuleIds]);

  const resolvedCaseIds = useMemo(() => {
    const resolved = new Set<number>(selectedCaseIds);
    for (const tc of allCases) {
      if (expandedModuleIdSet.has(tc.moduleId)) {
        resolved.add(tc.id);
      }
    }
    return resolved;
  }, [allCases, expandedModuleIdSet, selectedCaseIds]);

  function toggleModule(moduleId: number) {
    setSelectedModuleIds((prev) => {
      const next = new Set(prev);
      if (next.has(moduleId)) {
        next.delete(moduleId);
      } else {
        next.add(moduleId);
      }
      return next;
    });
  }

  function toggleCase(caseId: number) {
    setSelectedCaseIds((prev) => {
      const next = new Set(prev);
      if (next.has(caseId)) {
        next.delete(caseId);
      } else {
        next.add(caseId);
      }
      return next;
    });
  }

  function selectAllModules() {
    setSelectedModuleIds(new Set(flatModules.map((m) => m.node.id)));
  }

  function clearAllModules() {
    setSelectedModuleIds(new Set());
  }

  function selectAllFilteredCases() {
    setSelectedCaseIds((prev) => {
      const next = new Set(prev);
      for (const tc of filteredCases) {
        next.add(tc.id);
      }
      return next;
    });
  }

  function clearAllCases() {
    setSelectedCaseIds(new Set());
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setSubmitError('Test run name is required.');
      return;
    }

    if (selectedModuleIds.size === 0 && selectedCaseIds.size === 0) {
      setSubmitError('Select at least one module or individual test case.');
      return;
    }

    if (!isLoadingCases && resolvedCaseIds.size === 0) {
      setSubmitError(
        includeChildModules
          ? 'Your selection contains 0 active test cases.'
          : 'Your selection contains 0 direct test cases. Try enabling "Include child sub-modules" or selecting cases directly.',
      );
      return;
    }

    setIsSubmitting(true);
    try {
      // Backend POST /api/projects/{projectId}/test-runs always expands moduleIds recursively.
      // When "Include child sub-modules" is unchecked, send resolved direct testCaseIds instead.
      const payload = includeChildModules
        ? {
            name: trimmedName,
            description: description.trim() || null,
            environment: environment.trim() || null,
            moduleIds: Array.from(selectedModuleIds),
            testCaseIds: Array.from(selectedCaseIds),
          }
        : {
            name: trimmedName,
            description: description.trim() || null,
            environment: environment.trim() || null,
            moduleIds: [],
            testCaseIds: Array.from(resolvedCaseIds),
          };

      const created = await createTestRunApi(projectId, payload);
      onCreated(created);
    } catch (err) {
      if (err instanceof ApiError) {
        setSubmitError(err.message);
      } else {
        setSubmitError('Failed to create test run. Please try again.');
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
      aria-labelledby="create-run-modal-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <PlayCircle className="h-4 w-4 text-indigo-600" />
            <h2 id="create-run-modal-title" className="text-sm font-semibold text-slate-900">
              New Test Run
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

        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
            {submitError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{submitError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label
                  htmlFor="run-name-input"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Run Name <span className="text-red-500">*</span>
                </label>
                <input
                  id="run-name-input"
                  type="text"
                  required
                  maxLength={200}
                  autoFocus
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Release 2.4 Regression"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="run-env-input"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Environment
                </label>
                <input
                  id="run-env-input"
                  type="text"
                  maxLength={100}
                  value={environment}
                  onChange={(e) => setEnvironment(e.target.value)}
                  placeholder="e.g., Staging"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                />
                <div className="mt-1 flex flex-wrap gap-1">
                  {ENVIRONMENT_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setEnvironment(preset)}
                      className={`rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                        environment === preset
                          ? 'bg-indigo-100 text-indigo-700'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor="run-desc-input"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Description
              </label>
              <textarea
                id="run-desc-input"
                rows={2}
                maxLength={2000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional build version, scope notes, or release goal..."
                className="w-full resize-y rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              />
            </div>

            {/* Scope Selector */}
            <div className="rounded-lg border border-slate-200 bg-slate-50/50">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-2 rounded-t-lg">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setActiveSelectionTab('modules')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      activeSelectionTab === 'modules'
                        ? 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <FolderTree className="h-3.5 w-3.5" />
                    <span>Modules ({selectedModuleIds.size})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveSelectionTab('cases')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      activeSelectionTab === 'cases'
                        ? 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <ListChecks className="h-3.5 w-3.5" />
                    <span>Individual Cases ({selectedCaseIds.size})</span>
                  </button>
                </div>

                {activeSelectionTab === 'modules' && (
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={includeChildModules}
                      onChange={(e) => setIncludeChildModules(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>Include child sub-modules</span>
                  </label>
                )}
              </div>

              {activeSelectionTab === 'modules' ? (
                <div className="p-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="relative flex-1">
                      <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={moduleSearch}
                        onChange={(e) => setModuleSearch(e.target.value)}
                        placeholder="Filter modules..."
                        className="w-full rounded-md border border-slate-200 bg-white py-1.5 pr-2.5 pl-8 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={selectAllModules}
                        className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
                      >
                        Select all
                      </button>
                      <button
                        type="button"
                        onClick={clearAllModules}
                        className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
                      >
                        Clear
                      </button>
                    </div>
                  </div>

                  <div className="max-h-56 overflow-y-auto rounded-md border border-slate-200 bg-white divide-y divide-slate-100">
                    {filteredModules.length === 0 ? (
                      <div className="px-3 py-6 text-center text-xs text-slate-500">
                        No modules found in this project.
                      </div>
                    ) : (
                      filteredModules.map(({ node, depth }) => {
                        const checked = selectedModuleIds.has(node.id);
                        const caseCountDisplay = includeChildModules
                          ? node.caseCount
                          : node.directCaseCount;
                        return (
                          <label
                            key={node.id}
                            className={`flex cursor-pointer items-center justify-between px-3 py-1.5 text-xs hover:bg-slate-50 ${
                              checked ? 'bg-indigo-50/40' : ''
                            }`}
                            style={{ paddingLeft: `${12 + depth * 18}px` }}
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleModule(node.id)}
                                className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                              />
                              <span className="truncate font-medium text-slate-800">
                                {node.name}
                              </span>
                            </div>
                            <span className="ml-2 shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 tabular-nums">
                              {caseCountDisplay} {caseCountDisplay === 1 ? 'case' : 'cases'}
                            </span>
                          </label>
                        );
                      })
                    )}
                  </div>
                </div>
              ) : (
                <div className="p-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="relative flex-1">
                      <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={caseSearch}
                        onChange={(e) => setCaseSearch(e.target.value)}
                        placeholder="Search by key, title, or module path..."
                        className="w-full rounded-md border border-slate-200 bg-white py-1.5 pr-2.5 pl-8 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={selectAllFilteredCases}
                        className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
                      >
                        Select visible
                      </button>
                      <button
                        type="button"
                        onClick={clearAllCases}
                        className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
                      >
                        Clear
                      </button>
                    </div>
                  </div>

                  {casesError ? (
                    <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                      {casesError}
                    </div>
                  ) : isLoadingCases ? (
                    <div className="flex items-center justify-center py-8 text-xs text-slate-500">
                      <Loader2 className="mr-2 h-4 w-4 animate-spin text-indigo-600" />
                      Loading test cases...
                    </div>
                  ) : (
                    <div className="max-h-56 overflow-y-auto rounded-md border border-slate-200 bg-white divide-y divide-slate-100">
                      {filteredCases.length === 0 ? (
                        <div className="px-3 py-6 text-center text-xs text-slate-500">
                          No matching test cases found.
                        </div>
                      ) : (
                        filteredCases.map((tc) => {
                          const manuallyChecked = selectedCaseIds.has(tc.id);
                          const includedViaModule = expandedModuleIdSet.has(tc.moduleId);
                          const priorityMeta = PRIORITY_META[tc.priority];

                          return (
                            <label
                              key={tc.id}
                              className={`flex cursor-pointer items-center justify-between gap-2 px-3 py-1.5 text-xs hover:bg-slate-50 ${
                                manuallyChecked || includedViaModule ? 'bg-indigo-50/40' : ''
                              }`}
                            >
                              <div className="flex min-w-0 items-center gap-2">
                                <input
                                  type="checkbox"
                                  checked={manuallyChecked}
                                  onChange={() => toggleCase(tc.id)}
                                  className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                                />
                                <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700">
                                  {tc.caseKey}
                                </span>
                                <div className="min-w-0">
                                  <div className="truncate font-medium text-slate-800">
                                    {tc.title}
                                  </div>
                                  <div className="truncate text-[10px] text-slate-500">
                                    {tc.modulePath}
                                  </div>
                                </div>
                              </div>
                              <div className="flex shrink-0 items-center gap-1.5">
                                {includedViaModule && !manuallyChecked && (
                                  <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700">
                                    via module
                                  </span>
                                )}
                                <span
                                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ${priorityMeta.className}`}
                                >
                                  {priorityMeta.label}
                                </span>
                              </div>
                            </label>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3">
            <div className="flex items-center gap-1.5 text-xs text-slate-600">
              <CheckSquare className="h-4 w-4 text-indigo-600" />
              <span>
                <strong className="font-semibold text-slate-900 tabular-nums">
                  {isLoadingCases ? '...' : resolvedCaseIds.size}
                </strong>{' '}
                {resolvedCaseIds.size === 1 ? 'test case' : 'test cases'} will be snapshotted
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting || isLoadingCases}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Creating Run...</span>
                  </>
                ) : (
                  <>
                    <PlayCircle className="h-3.5 w-3.5" />
                    <span>Create Test Run</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
