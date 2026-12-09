import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Clock,
  Copy,
  History,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { ApiError } from '../../api/client';
import {
  cloneTestCaseApi,
  createTestCaseApi,
  getTestCaseByIdApi,
  getTestCaseHistoryApi,
  getTestCaseWorkItemsApi,
  updateTestCaseApi,
} from '../../api/testCases';
import type {
  AutomationStatus,
  LinkedWorkItemDto,
  ModuleTreeNodeDto,
  TestCaseDetailDto,
  TestCaseHistoryDto,
  TestCasePriority,
  TestCaseType,
} from '../../types/api';
import { flattenModuleTree } from '../../utils/moduleTree';
import {
  AUTOMATION_META,
  AUTOMATION_OPTIONS,
  PRIORITY_META,
  PRIORITY_OPTIONS,
  TYPE_OPTIONS,
} from '../../utils/testCaseBadges';
import {
  WORK_ITEM_STATUS_META,
  WORK_ITEM_TYPE_META,
} from '../../utils/workItemBadges';
import { getWorkItemDetailPath } from '../../utils/workspaceNavigation';

export type TestCaseDrawerMode =
  | { kind: 'create'; defaultModuleId: number }
  | { kind: 'edit'; testCaseId: number };

interface EditableStep {
  localId: string;
  action: string;
  testData: string;
  expectedResult: string;
}

interface TestCaseDrawerProps {
  projectId: number;
  mode: TestCaseDrawerMode;
  tree: ModuleTreeNodeDto[];
  canEditTestCases: boolean;
  canDeleteTestCases: boolean;
  onClose: () => void;
  onCreated: (created: TestCaseDetailDto) => void;
  onUpdated: (updated: TestCaseDetailDto) => void;
  onCloned: (cloned: TestCaseDetailDto) => void;
  onRequestDelete: (testCase: { id: number; caseKey: string; title: string }) => void;
}

type DrawerTab = 'details' | 'history';

function parseTagInput(raw: string): string[] {
  return raw
    .split(',')
    .map((part) => part.trim().toLowerCase())
    .filter((part) => part.length > 0);
}

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function TestCaseDrawer({
  projectId,
  mode,
  tree,
  canEditTestCases,
  canDeleteTestCases,
  onClose,
  onCreated,
  onUpdated,
  onCloned,
  onRequestDelete,
}: TestCaseDrawerProps) {
  const navigate = useNavigate();
  const flatModules = useMemo(() => flattenModuleTree(tree), [tree]);
  const nextStepKeyRef = useRef(1);
  const createLocalStepId = useCallback(() => {
    nextStepKeyRef.current += 1;
    return `step-${nextStepKeyRef.current}`;
  }, []);

  const [activeTab, setActiveTab] = useState<DrawerTab>('details');
  const [detail, setDetail] = useState<TestCaseDetailDto | null>(null);
  const [isLoading, setIsLoading] = useState(mode.kind === 'edit');
  const [loadError, setLoadError] = useState<string | null>(null);

  // Form state
  const [moduleId, setModuleId] = useState<number>(
    mode.kind === 'create' ? mode.defaultModuleId : (flatModules[0]?.node.id ?? 0),
  );
  const [title, setTitle] = useState('');
  const [preconditions, setPreconditions] = useState('');
  const [priority, setPriority] = useState<TestCasePriority>('Medium');
  const [type, setType] = useState<TestCaseType>('Functional');
  const [automationStatus, setAutomationStatus] = useState<AutomationStatus>('Manual');
  const [tags, setTags] = useState<string[]>([]);
  const [tagDraft, setTagDraft] = useState('');
  const [steps, setSteps] = useState<EditableStep[]>([]);
  const [rowVersion, setRowVersion] = useState('');

  const [formError, setFormError] = useState<string | null>(null);
  const [conflictMessage, setConflictMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isReloadingLatest, setIsReloadingLatest] = useState(false);
  const [isCloning, setIsCloning] = useState(false);

  // History state
  const [history, setHistory] = useState<TestCaseHistoryDto[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historyLoadedForVersion, setHistoryLoadedForVersion] = useState<number | null>(null);

  // Reverse traceability: Linked work items / requirements
  const [linkedWorkItems, setLinkedWorkItems] = useState<LinkedWorkItemDto[]>([]);
  const [isLoadingLinkedWorkItems, setIsLoadingLinkedWorkItems] = useState(false);
  const [linkedWorkItemsError, setLinkedWorkItemsError] = useState<string | null>(null);

  const applyDetailToForm = useCallback(
    (dto: TestCaseDetailDto) => {
      setDetail(dto);
      setModuleId(dto.moduleId);
      setTitle(dto.title);
      setPreconditions(dto.preconditions ?? '');
      setPriority(dto.priority);
      setType(dto.type);
      setAutomationStatus(dto.automationStatus);
      setTags(dto.tags);
      setTagDraft('');
      setRowVersion(dto.rowVersion);
      setSteps(
        dto.steps.map((step) => ({
          localId: createLocalStepId(),
          action: step.action,
          testData: step.testData ?? '',
          expectedResult: step.expectedResult,
        })),
      );
      setFormError(null);
      setConflictMessage(null);
    },
    [createLocalStepId],
  );

  // Load detail on open / mode change
  useEffect(() => {
    setActiveTab('details');
    setFormError(null);
    setConflictMessage(null);
    setHistory([]);
    setHistoryError(null);
    setHistoryLoadedForVersion(null);
    setLinkedWorkItems([]);
    setLinkedWorkItemsError(null);

    if (mode.kind === 'create') {
      setDetail(null);
      setIsLoading(false);
      setIsLoadingLinkedWorkItems(false);
      setLoadError(null);
      setModuleId(mode.defaultModuleId);
      setTitle('');
      setPreconditions('');
      setPriority('Medium');
      setType('Functional');
      setAutomationStatus('Manual');
      setTags([]);
      setTagDraft('');
      setSteps([]);
      setRowVersion('');
      return;
    }

    const controller = new AbortController();
    setIsLoading(true);
    setLoadError(null);
    setIsLoadingLinkedWorkItems(true);

    getTestCaseByIdApi(mode.testCaseId, controller.signal)
      .then((dto) => {
        if (!controller.signal.aborted) {
          applyDetailToForm(dto);
        }
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError) {
          setLoadError(err.message);
        } else {
          setLoadError('Unable to load test case details.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    getTestCaseWorkItemsApi(mode.testCaseId, controller.signal)
      .then((workItems) => {
        if (!controller.signal.aborted) {
          setLinkedWorkItems(workItems);
        }
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setLinkedWorkItemsError(
          err instanceof ApiError ? err.message : 'Unable to load linked work items.',
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoadingLinkedWorkItems(false);
        }
      });

    return () => controller.abort();
  }, [mode, applyDetailToForm]);

  // Escape key closes drawer
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const loadHistory = useCallback(async (testCaseId: number, currentVersion: number) => {
    setIsLoadingHistory(true);
    setHistoryError(null);
    try {
      const items = await getTestCaseHistoryApi(testCaseId);
      setHistory(items);
      setHistoryLoadedForVersion(currentVersion);
    } catch (err) {
      if (err instanceof ApiError) {
        setHistoryError(err.message);
      } else {
        setHistoryError('Unable to load version history.');
      }
    } finally {
      setIsLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    if (
      activeTab === 'history' &&
      mode.kind === 'edit' &&
      detail &&
      historyLoadedForVersion !== detail.version
    ) {
      void loadHistory(mode.testCaseId, detail.version);
    }
  }, [activeTab, mode, detail, historyLoadedForVersion, loadHistory]);

  function addDraftTags(raw: string) {
    const parsed = parseTagInput(raw);
    if (parsed.length === 0) return;
    setTags((prev) => {
      const existing = new Set(prev);
      const next = [...prev];
      for (const item of parsed) {
        if (!existing.has(item)) {
          existing.add(item);
          next.push(item);
        }
      }
      return next;
    });
    setTagDraft('');
  }

  function handleTagKeyDown(e: ReactKeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addDraftTags(tagDraft);
    } else if (e.key === 'Backspace' && tagDraft.length === 0 && tags.length > 0) {
      setTags((prev) => prev.slice(0, -1));
    }
  }

  function removeTag(tagToRemove: string) {
    setTags((prev) => prev.filter((t) => t !== tagToRemove));
  }

  function handleAddStep() {
    setSteps((prev) => [
      ...prev,
      { localId: createLocalStepId(), action: '', testData: '', expectedResult: '' },
    ]);
  }

  function handleUpdateStep(
    localId: string,
    field: 'action' | 'testData' | 'expectedResult',
    value: string,
  ) {
    setSteps((prev) =>
      prev.map((step) => (step.localId === localId ? { ...step, [field]: value } : step)),
    );
  }

  function handleMoveStep(index: number, direction: -1 | 1) {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= steps.length) return;
    setSteps((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(targetIndex, 0, moved);
      return next;
    });
  }

  function handleRemoveStep(localId: string) {
    setSteps((prev) => prev.filter((step) => step.localId !== localId));
  }

  async function handleReloadLatest() {
    if (mode.kind !== 'edit') return;
    setIsReloadingLatest(true);
    setFormError(null);
    try {
      const latest = await getTestCaseByIdApi(mode.testCaseId);
      applyDetailToForm(latest);
      setHistoryLoadedForVersion(null);
      onUpdated(latest);
    } catch (err) {
      if (err instanceof ApiError) {
        setFormError(err.message);
      } else {
        setFormError('Failed to reload latest test case version.');
      }
    } finally {
      setIsReloadingLatest(false);
    }
  }

  async function handleCloneInDrawer() {
    if (mode.kind !== 'edit' || !detail || !canEditTestCases) return;
    setIsCloning(true);
    setFormError(null);
    try {
      const cloned = await cloneTestCaseApi(detail.id);
      onCloned(cloned);
    } catch (err) {
      if (err instanceof ApiError) {
        setFormError(err.message);
      } else {
        setFormError('Failed to clone test case.');
      }
    } finally {
      setIsCloning(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!canEditTestCases) return;

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setFormError('Test case title is required.');
      return;
    }

    if (!moduleId) {
      setFormError('Please select a target module.');
      return;
    }

    for (let i = 0; i < steps.length; i += 1) {
      if (!steps[i].action.trim()) {
        setFormError(`Step ${i + 1}: Action is required.`);
        return;
      }
    }

    // Include any uncommitted tag draft cleanly
    const combinedTags = [...tags];
    for (const draftItem of parseTagInput(tagDraft)) {
      if (!combinedTags.includes(draftItem)) {
        combinedTags.push(draftItem);
      }
    }

    const normalizedSteps = steps.map((step) => ({
      action: step.action.trim(),
      testData: step.testData.trim().length > 0 ? step.testData.trim() : null,
      expectedResult: step.expectedResult.trim(),
    }));

    const normalizedPreconditions =
      preconditions.trim().length > 0 ? preconditions.trim() : null;

    setFormError(null);
    setIsSaving(true);

    try {
      if (mode.kind === 'create') {
        const created = await createTestCaseApi(projectId, {
          moduleId,
          title: trimmedTitle,
          preconditions: normalizedPreconditions,
          priority,
          type,
          automationStatus,
          tags: combinedTags,
          steps: normalizedSteps,
        });
        onCreated(created);
      } else {
        const updated = await updateTestCaseApi(mode.testCaseId, {
          moduleId,
          title: trimmedTitle,
          preconditions: normalizedPreconditions,
          priority,
          type,
          automationStatus,
          tags: combinedTags,
          steps: normalizedSteps,
          rowVersion,
        });
        applyDetailToForm(updated);
        setHistoryLoadedForVersion(null);
        onUpdated(updated);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setConflictMessage(
          err.message ||
            'This test case was modified by another user. Reload the latest version before saving.',
        );
      } else if (err instanceof ApiError) {
        setFormError(err.message);
      } else {
        setFormError('Failed to save test case. Please try again.');
      }
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-slate-900/30 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={mode.kind === 'create' ? 'New Test Case' : 'Test Case Inspector'}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="flex h-full w-full max-w-2xl flex-col border-l border-slate-200 bg-white shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div className="flex min-w-0 items-center gap-2">
            {mode.kind === 'create' ? (
              <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700 ring-1 ring-indigo-200">
                New Test Case
              </span>
            ) : (
              <>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-800">
                  {detail?.caseKey ?? `#${mode.testCaseId}`}
                </span>
                {detail && (
                  <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                    v{detail.version}
                  </span>
                )}
              </>
            )}
            {!canEditTestCases && (
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">
                Read-only
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {mode.kind === 'edit' && detail && canEditTestCases && (
              <button
                type="button"
                onClick={handleCloneInDrawer}
                disabled={isCloning}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                title="Clone test case"
              >
                <Copy className="h-3.5 w-3.5 text-slate-500" />
                <span>{isCloning ? 'Cloning...' : 'Clone'}</span>
              </button>
            )}

            {mode.kind === 'edit' && detail && canDeleteTestCases && (
              <button
                type="button"
                onClick={() =>
                  onRequestDelete({
                    id: detail.id,
                    caseKey: detail.caseKey,
                    title: detail.title,
                  })
                }
                className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
                title="Delete test case"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="Close drawer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Drawer Tabs */}
        {mode.kind === 'edit' && (
          <div className="flex items-center gap-1 border-b border-slate-200 bg-slate-50/70 px-5">
            <button
              type="button"
              onClick={() => setActiveTab('details')}
              className={`border-b-2 px-3 py-2 text-xs font-medium transition-colors ${
                activeTab === 'details'
                  ? 'border-indigo-600 text-indigo-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              Details & Steps
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium transition-colors ${
                activeTab === 'history'
                  ? 'border-indigo-600 text-indigo-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <History className="h-3.5 w-3.5" />
              <span>History</span>
              {detail && (
                <span className="rounded-full bg-slate-200/80 px-1.5 py-0.2 text-[10px] font-semibold text-slate-600">
                  v{detail.version}
                </span>
              )}
            </button>
          </div>
        )}

        {/* Drawer Body */}
        {isLoading ? (
          <div className="flex flex-1 items-center justify-center text-xs text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-indigo-600" />
            <span>Loading test case...</span>
          </div>
        ) : loadError ? (
          <div className="flex flex-1 items-center justify-center p-6">
            <div className="max-w-sm rounded-xl border border-red-200 bg-red-50 p-4 text-center text-xs text-red-700">
              <AlertCircle className="mx-auto mb-1.5 h-5 w-5" />
              <p>{loadError}</p>
            </div>
          </div>
        ) : activeTab === 'history' && mode.kind === 'edit' ? (
          <div className="tcm-scroll flex-1 overflow-y-auto p-5">
            {isLoadingHistory ? (
              <div className="flex items-center justify-center py-12 text-xs text-slate-500">
                <Loader2 className="mr-2 h-4 w-4 animate-spin text-indigo-600" />
                <span>Loading version history...</span>
              </div>
            ) : historyError ? (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{historyError}</span>
              </div>
            ) : history.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500">
                No history entries recorded for this test case.
              </div>
            ) : (
              <ol className="relative ml-2.5 space-y-4 border-l border-slate-200 pl-5">
                {history.map((entry) => (
                  <li key={entry.id} className="relative">
                    <span className="absolute -left-[25px] top-1 flex h-2.5 w-2.5 rounded-full border-2 border-white bg-indigo-500 ring-1 ring-indigo-200" />
                    <div className="rounded-lg border border-slate-200 bg-white p-3 shadow-2xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-indigo-700">
                            v{entry.version}
                          </span>
                          <span className="text-xs font-medium text-slate-800">
                            {entry.changedByName}
                          </span>
                        </div>
                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                          <Clock className="h-3 w-3" />
                          {formatDateTime(entry.changedAt)}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs text-slate-600">{entry.summary}</p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
            <div className="tcm-scroll flex-1 space-y-4 overflow-y-auto p-5">
              {/* Concurrency Conflict Banner */}
              {conflictMessage && (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900"
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <div>
                      <div className="font-semibold">Version conflict detected (409)</div>
                      <p className="mt-0.5 text-amber-800">{conflictMessage}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleReloadLatest}
                    disabled={isReloadingLatest}
                    className="inline-flex items-center gap-1.5 rounded-md bg-amber-600 px-3 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-amber-700 disabled:opacity-60"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${isReloadingLatest ? 'animate-spin' : ''}`}
                    />
                    <span>{isReloadingLatest ? 'Reloading...' : 'Reload Latest'}</span>
                  </button>
                </div>
              )}

              {formError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Title */}
              <div>
                <label
                  htmlFor="tc-title"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Title <span className="text-red-500">*</span>
                </label>
                <input
                  id="tc-title"
                  type="text"
                  required
                  maxLength={300}
                  disabled={!canEditTestCases}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Verify user can sign in with valid credentials"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50 disabled:text-slate-600"
                />
              </div>

              {/* Module + Facets Grid */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="tc-module"
                    className="mb-1 block text-xs font-medium text-slate-700"
                  >
                    Module <span className="text-red-500">*</span>
                  </label>
                  <select
                    id="tc-module"
                    disabled={!canEditTestCases}
                    value={moduleId}
                    onChange={(e) => setModuleId(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50 disabled:text-slate-600"
                  >
                    {flatModules.map(({ node, depth }) => (
                      <option key={node.id} value={node.id}>
                        {`${'— '.repeat(depth)}${node.name}`}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="tc-priority"
                    className="mb-1 block text-xs font-medium text-slate-700"
                  >
                    Priority
                  </label>
                  <select
                    id="tc-priority"
                    disabled={!canEditTestCases}
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as TestCasePriority)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50 disabled:text-slate-600"
                  >
                    {PRIORITY_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {PRIORITY_META[opt].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="tc-type"
                    className="mb-1 block text-xs font-medium text-slate-700"
                  >
                    Type
                  </label>
                  <select
                    id="tc-type"
                    disabled={!canEditTestCases}
                    value={type}
                    onChange={(e) => setType(e.target.value as TestCaseType)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50 disabled:text-slate-600"
                  >
                    {TYPE_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="tc-automation"
                    className="mb-1 block text-xs font-medium text-slate-700"
                  >
                    Automation Status
                  </label>
                  <select
                    id="tc-automation"
                    disabled={!canEditTestCases}
                    value={automationStatus}
                    onChange={(e) => setAutomationStatus(e.target.value as AutomationStatus)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50 disabled:text-slate-600"
                  >
                    {AUTOMATION_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {AUTOMATION_META[opt].label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Tags */}
              <div>
                <label
                  htmlFor="tc-tags"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Tags
                </label>
                <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-100">
                  <Tag className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  {tags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                    >
                      <span>{tag}</span>
                      {canEditTestCases && (
                        <button
                          type="button"
                          onClick={() => removeTag(tag)}
                          className="rounded-full text-slate-400 hover:text-slate-700"
                          aria-label={`Remove tag ${tag}`}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </span>
                  ))}
                  {canEditTestCases && (
                    <input
                      id="tc-tags"
                      type="text"
                      value={tagDraft}
                      onChange={(e) => setTagDraft(e.target.value)}
                      onKeyDown={handleTagKeyDown}
                      onBlur={() => addDraftTags(tagDraft)}
                      placeholder={tags.length === 0 ? 'Add tag and press Enter...' : 'Add tag...'}
                      className="min-w-[120px] flex-1 border-0 bg-transparent py-0.5 text-xs text-slate-800 outline-none placeholder:text-slate-400"
                    />
                  )}
                  {!canEditTestCases && tags.length === 0 && (
                    <span className="py-0.5 text-xs text-slate-400">No tags</span>
                  )}
                </div>
              </div>

              {/* Preconditions */}
              <div>
                <label
                  htmlFor="tc-preconditions"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Preconditions
                </label>
                <textarea
                  id="tc-preconditions"
                  rows={2}
                  maxLength={4000}
                  disabled={!canEditTestCases}
                  value={preconditions}
                  onChange={(e) => setPreconditions(e.target.value)}
                  placeholder="Optional setup state or test data prerequisites..."
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50 disabled:text-slate-600"
                />
              </div>

              {/* Ordered Test Steps */}
              <div className="border-t border-slate-200 pt-4">
                <div className="mb-2.5 flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-semibold text-slate-900">
                      Test Steps ({steps.length})
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Define ordered actions and expected outcomes.
                    </p>
                  </div>
                  {canEditTestCases && (
                    <button
                      type="button"
                      onClick={handleAddStep}
                      className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 ring-1 ring-indigo-200 hover:bg-indigo-100"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add Step</span>
                    </button>
                  )}
                </div>

                {steps.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 py-6 text-center text-xs text-slate-500">
                    No steps yet.{' '}
                    {canEditTestCases && (
                      <button
                        type="button"
                        onClick={handleAddStep}
                        className="font-medium text-indigo-600 hover:underline"
                      >
                        Add your first step
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {steps.map((step, index) => (
                      <div
                        key={step.localId}
                        className="rounded-lg border border-slate-200 bg-slate-50/60 p-3"
                      >
                        <div className="mb-2 flex items-center justify-between">
                          <span className="inline-flex h-5 items-center rounded bg-slate-200/80 px-2 text-[11px] font-semibold text-slate-700">
                            Step {index + 1}
                          </span>
                          {canEditTestCases && (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={index === 0}
                                onClick={() => handleMoveStep(index, -1)}
                                title="Move step up"
                                aria-label={`Move step ${index + 1} up`}
                                className="rounded p-1 text-slate-500 hover:bg-slate-200 hover:text-slate-800 disabled:cursor-not-allowed disabled:opacity-35"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={index === steps.length - 1}
                                onClick={() => handleMoveStep(index, 1)}
                                title="Move step down"
                                aria-label={`Move step ${index + 1} down`}
                                className="rounded p-1 text-slate-500 hover:bg-slate-200 hover:text-slate-800 disabled:cursor-not-allowed disabled:opacity-35"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveStep(step.localId)}
                                title="Delete step"
                                aria-label={`Delete step ${index + 1}`}
                                className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="space-y-2">
                          <div>
                            <label className="mb-0.5 block text-[11px] font-medium text-slate-600">
                              Action <span className="text-red-500">*</span>
                            </label>
                            <textarea
                              rows={2}
                              maxLength={2000}
                              disabled={!canEditTestCases}
                              value={step.action}
                              onChange={(e) =>
                                handleUpdateStep(step.localId, 'action', e.target.value)
                              }
                              placeholder="Action performed by the tester..."
                              className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-100 disabled:text-slate-600"
                            />
                          </div>

                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <div>
                              <label className="mb-0.5 block text-[11px] font-medium text-slate-600">
                                Test Data
                              </label>
                              <textarea
                                rows={2}
                                maxLength={2000}
                                disabled={!canEditTestCases}
                                value={step.testData}
                                onChange={(e) =>
                                  handleUpdateStep(step.localId, 'testData', e.target.value)
                                }
                                placeholder="Optional input values..."
                                className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-100 disabled:text-slate-600"
                              />
                            </div>
                            <div>
                              <label className="mb-0.5 block text-[11px] font-medium text-slate-600">
                                Expected Result
                              </label>
                              <textarea
                                rows={2}
                                maxLength={2000}
                                disabled={!canEditTestCases}
                                value={step.expectedResult}
                                onChange={(e) =>
                                  handleUpdateStep(
                                    step.localId,
                                    'expectedResult',
                                    e.target.value,
                                  )
                                }
                                placeholder="Optional expected system response..."
                                className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-100 disabled:text-slate-600"
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {mode.kind === 'edit' && detail && (
                <div className="border-t border-slate-200 pt-4">
                  <div className="mb-2 flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                      <Link2 className="h-3.5 w-3.5 text-indigo-600" />
                      <span>Linked Work Items / Requirements ({linkedWorkItems.length})</span>
                    </div>
                  </div>

                  {isLoadingLinkedWorkItems ? (
                    <div className="flex items-center py-3 text-xs text-slate-500">
                      <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin text-indigo-600" />
                      <span>Loading linked work items...</span>
                    </div>
                  ) : linkedWorkItemsError ? (
                    <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                      <span>{linkedWorkItemsError}</span>
                    </div>
                  ) : linkedWorkItems.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-3 py-3 text-center text-[11px] text-slate-500">
                      Not linked to any requirements or work items yet.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
                      {linkedWorkItems.map((wi) => {
                        const wiTypeMeta = WORK_ITEM_TYPE_META[wi.type];
                        const WiTypeIcon = wiTypeMeta.icon;
                        const wiStatusMeta = WORK_ITEM_STATUS_META[wi.status];

                        return (
                          <button
                            key={wi.workItemId}
                            type="button"
                            onClick={() => navigate(getWorkItemDetailPath(projectId, wi.workItemId))}
                            title={`Open ${wi.workItemKey} in Issues`}
                            className="group flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors hover:bg-indigo-50/40"
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <span
                                className={`inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium ${wiTypeMeta.badgeClass}`}
                              >
                                <WiTypeIcon className={`h-3 w-3 ${wiTypeMeta.iconClass}`} />
                                <span>{wiTypeMeta.label}</span>
                              </span>
                              <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                                {wi.workItemKey}
                              </span>
                              <span className="truncate font-medium text-slate-800 group-hover:text-indigo-700">
                                {wi.title}
                              </span>
                            </div>

                            <div className="flex shrink-0 items-center gap-2">
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${wiStatusMeta.badgeClass}`}
                              >
                                {wiStatusMeta.label}
                              </span>
                              <ArrowUpRight className="h-3.5 w-3.5 text-slate-400 group-hover:text-indigo-600" />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {mode.kind === 'edit' && detail && (
                <div className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
                  <div>
                    Created by <span className="font-medium text-slate-700">{detail.createdByName}</span>{' '}
                    on {formatDateTime(detail.createdAt)}
                  </div>
                  <div className="mt-0.5">
                    Last updated by{' '}
                    <span className="font-medium text-slate-700">{detail.updatedByName}</span> on{' '}
                    {formatDateTime(detail.updatedAt)}
                  </div>
                </div>
              )}
            </div>

            {/* Sticky Drawer Footer */}
            <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {canEditTestCases ? 'Cancel' : 'Close'}
              </button>
              {canEditTestCases && (
                <button
                  type="submit"
                  disabled={isSaving || Boolean(conflictMessage)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>
                    {isSaving
                      ? 'Saving...'
                      : mode.kind === 'create'
                        ? 'Create Test Case'
                        : 'Save Changes'}
                  </span>
                </button>
              )}
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
