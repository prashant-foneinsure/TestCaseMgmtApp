import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  FolderPlus,
  Loader2,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { ApiError } from '../../api/client';
import { bulkCreateTestCasesApi } from '../../api/testCases';
import type {
  AutomationStatus,
  BulkCreateTestCasesResponse,
  BulkImportRowErrorDto,
  BulkTestCaseItemRequest,
  ModuleTreeNodeDto,
  ProjectDto,
  TestCasePriority,
  TestCaseType,
  TestStepRequest,
} from '../../types/api';
import { flattenModulePaths, flattenModuleTree } from '../../utils/moduleTree';
import {
  AUTOMATION_META,
  PRIORITY_META,
} from '../../utils/testCaseBadges';

interface PasteFromAiModalProps {
  project: ProjectDto;
  tree: ModuleTreeNodeDto[];
  selectedModuleId: number | null;
  canManageModules: boolean;
  onClose: () => void;
  onImported: (result: BulkCreateTestCasesResponse) => void;
}

interface ParsedAiCaseDraft {
  uid: string;
  selected: boolean;
  modulePath: string;
  title: string;
  preconditions: string;
  priority: TestCasePriority;
  type: TestCaseType;
  automationStatus: AutomationStatus;
  tags: string[];
  steps: TestStepRequest[];
  clientWarning: string | null;
}

const SAMPLE_AI_JSON = JSON.stringify(
  [
    {
      modulePath: 'Authentication / Login',
      title: 'Verify user can sign in with valid email and password',
      preconditions: 'User account is active and password has been configured.',
      priority: 'High',
      type: 'Smoke',
      automationStatus: 'Automated',
      tags: ['auth', 'smoke'],
      steps: [
        {
          action: 'Navigate to /login and enter valid credentials',
          testData: 'qa@example.com / StrongPass!1',
          expectedResult: 'Credentials are accepted and login request returns 200 OK.',
        },
        {
          action: 'Verify user lands on Projects workspace',
          testData: null,
          expectedResult: 'Top bar shows user full name and active project list.',
        },
      ],
    },
    {
      modulePath: 'Authentication / Login',
      title: 'Verify login rejects invalid password with 401 error',
      preconditions: 'User account exists.',
      priority: 'Medium',
      type: 'Security',
      automationStatus: 'Manual',
      tags: ['auth', 'negative'],
      steps: [
        {
          action: 'Submit login form with wrong password',
          testData: 'qa@example.com / WrongPass',
          expectedResult: 'Inline error alert is shown and no JWT token is stored.',
        },
      ],
    },
  ],
  null,
  2,
);

export function PasteFromAiModal({
  project,
  tree,
  selectedModuleId,
  canManageModules,
  onClose,
  onImported,
}: PasteFromAiModalProps) {
  const flatModules = useMemo(() => flattenModuleTree(tree), [tree]);
  const modulePathOptions = useMemo(() => flattenModulePaths(tree), [tree]);
  const selectedModulePath = useMemo(
    () => modulePathOptions.find((m) => m.id === selectedModuleId)?.path ?? '',
    [modulePathOptions, selectedModuleId],
  );

  const [rawInput, setRawInput] = useState('');
  const [parseError, setParseError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<ParsedAiCaseDraft[]>([]);
  const [expandedUids, setExpandedUids] = useState<Set<string>>(new Set());

  const [defaultModuleId, setDefaultModuleId] = useState<number | ''>(
    selectedModuleId ?? flatModules[0]?.node.id ?? '',
  );
  const [createMissingModules, setCreateMissingModules] = useState(canManageModules);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  const [isCheckingDryRun, setIsCheckingDryRun] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [dryRunResult, setDryRunResult] = useState<BulkCreateTestCasesResponse | null>(null);
  const [rowErrors, setRowErrors] = useState<BulkImportRowErrorDto[]>([]);

  function buildPromptText(): string {
    const existingPaths =
      modulePathOptions.length > 0
        ? modulePathOptions.map((m) => `- ${m.path}`).join('\n')
        : '- (No modules yet — propose logical paths like "Feature / Sub-feature")';

    return [
      `Generate comprehensive QA test cases for project "${project.name}" (${project.code}) as a valid JSON array ONLY (no markdown prose outside JSON).`,
      '',
      'Each item MUST follow this exact JSON schema:',
      '{',
      '  "modulePath": "Parent / Child",',
      '  "title": "Concise test case title (max 300 chars)",',
      '  "preconditions": "Optional setup conditions or null",',
      '  "priority": "Low | Medium | High | Critical",',
      '  "type": "Functional | Regression | Smoke | Security | Performance | Usability",',
      '  "automationStatus": "Manual | Automated | ToBeAutomated",',
      '  "tags": ["tag1", "tag2"],',
      '  "steps": [',
      '    { "action": "Step action", "testData": "Optional data or null", "expectedResult": "Optional expected outcome or empty string" }',
      '  ]',
      '}',
      '',
      selectedModulePath
        ? `Target focus module path: "${selectedModulePath}"`
        : 'Reuse existing module paths where appropriate:',
      existingPaths,
    ].join('\n');
  }

  async function handleCopyPrompt() {
    try {
      await navigator.clipboard.writeText(buildPromptText());
      setCopiedPrompt(true);
      window.setTimeout(() => setCopiedPrompt(false), 2000);
    } catch {
      setParseError('Could not access clipboard. Copy manually or paste your JSON below.');
    }
  }

  function handleParseJson(text: string) {
    setRawInput(text);
    setParseError(null);
    setSubmitError(null);
    setDryRunResult(null);
    setRowErrors([]);

    const trimmed = text.trim();
    if (!trimmed) {
      setDrafts([]);
      return;
    }

    const result = parseAiBulkJson(trimmed);
    if (result.error) {
      setParseError(result.error);
      setDrafts([]);
      return;
    }

    setDrafts(result.items);
    if (result.items.length > 0) {
      setExpandedUids(new Set([result.items[0].uid]));
    }
  }

  const selectedDrafts = useMemo(() => drafts.filter((d) => d.selected), [drafts]);
  const allSelected = drafts.length > 0 && selectedDrafts.length === drafts.length;

  function toggleAll(checked: boolean) {
    setDrafts((prev) => prev.map((d) => ({ ...d, selected: checked })));
    setDryRunResult(null);
  }

  function toggleOne(uid: string) {
    setDrafts((prev) =>
      prev.map((d) => (d.uid === uid ? { ...d, selected: !d.selected } : d)),
    );
    setDryRunResult(null);
  }

  function updateModulePath(uid: string, modulePath: string) {
    setDrafts((prev) =>
      prev.map((d) => (d.uid === uid ? { ...d, modulePath } : d)),
    );
    setDryRunResult(null);
  }

  function toggleExpand(uid: string) {
    setExpandedUids((prev) => {
      const next = new Set(prev);
      if (next.has(uid)) next.delete(uid);
      else next.add(uid);
      return next;
    });
  }

  function buildPayloadItems(): BulkTestCaseItemRequest[] {
    return selectedDrafts.map((d) => ({
      moduleId: null,
      modulePath: d.modulePath.trim() || null,
      title: d.title.trim(),
      preconditions: d.preconditions.trim() || null,
      priority: d.priority,
      type: d.type,
      automationStatus: d.automationStatus,
      tags: d.tags,
      steps: d.steps,
    }));
  }

  async function handleDryRun() {
    if (selectedDrafts.length === 0) return;

    setSubmitError(null);
    setRowErrors([]);
    setIsCheckingDryRun(true);
    try {
      const res = await bulkCreateTestCasesApi(project.id, {
        items: buildPayloadItems(),
        defaultModuleId: defaultModuleId === '' ? null : defaultModuleId,
        createMissingModules: canManageModules && createMissingModules,
        dryRun: true,
      });
      setDryRunResult(res);
      setRowErrors(res.errors);
    } catch (err) {
      if (err instanceof ApiError) {
        setSubmitError(err.message);
        if (err.rowErrors) setRowErrors(err.rowErrors);
      } else {
        setSubmitError('Failed to validate bulk test cases.');
      }
    } finally {
      setIsCheckingDryRun(false);
    }
  }

  async function handleSaveAll() {
    if (selectedDrafts.length === 0) return;

    setSubmitError(null);
    setRowErrors([]);
    setIsSaving(true);
    try {
      const res = await bulkCreateTestCasesApi(project.id, {
        items: buildPayloadItems(),
        defaultModuleId: defaultModuleId === '' ? null : defaultModuleId,
        createMissingModules: canManageModules && createMissingModules,
        dryRun: false,
      });
      onImported(res);
    } catch (err) {
      if (err instanceof ApiError) {
        setSubmitError(err.message);
        if (err.rowErrors) setRowErrors(err.rowErrors);
      } else {
        setSubmitError('Failed to save bulk test cases.');
      }
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="paste-ai-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 ring-1 ring-indigo-200/70">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h2 id="paste-ai-modal-title" className="text-sm font-semibold text-slate-900">
                Paste from AI — Bulk Test Case Generator
              </h2>
              <p className="text-[11px] text-slate-500">
                Copy the schema prompt, generate cases with any AI assistant, review, and save
                transactionally.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="tcm-scroll flex-1 space-y-4 overflow-y-auto p-5 text-xs">
          {/* Prompt Helper Bar */}
          <div className="flex flex-col gap-2 rounded-xl border border-indigo-200/80 bg-indigo-50/50 p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-semibold text-indigo-950">1. Copy JSON Prompt for AI</p>
              <p className="mt-0.5 text-[11px] text-indigo-800/80">
                Includes your project&apos;s module paths, enum values, and exact step schema.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => handleParseJson(SAMPLE_AI_JSON)}
                className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-indigo-700 hover:bg-indigo-50"
              >
                <Wand2 className="h-3 w-3" />
                <span>Load Sample</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopyPrompt()}
                className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-[11px] font-medium text-white shadow-xs hover:bg-indigo-700"
              >
                {copiedPrompt ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    <span>Copied Prompt!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy JSON Prompt</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Paste Box */}
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label htmlFor="ai-json-paste" className="font-semibold text-slate-800">
                2. Paste AI JSON Output
              </label>
              {rawInput && (
                <button
                  type="button"
                  onClick={() => handleParseJson('')}
                  className="text-[11px] font-medium text-slate-500 hover:text-slate-800"
                >
                  Clear
                </button>
              )}
            </div>
            <textarea
              id="ai-json-paste"
              rows={6}
              value={rawInput}
              onChange={(e) => handleParseJson(e.target.value)}
              placeholder='Paste JSON array [...] or { "items": [...] } here (markdown ```json fences are handled automatically)...'
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 p-3 font-mono text-[11px] text-slate-900 outline-none focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-100"
            />
            {parseError && (
              <div
                role="alert"
                className="mt-2 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] text-red-700"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{parseError}</span>
              </div>
            )}
          </div>

          {/* Interactive Preview Checklist */}
          {drafts.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 sm:flex-row sm:items-end sm:justify-between">
                <div className="grid flex-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="ai-default-module"
                      className="mb-1 block text-[11px] font-medium text-slate-700"
                    >
                      Fallback Module (when item Module Path is blank)
                    </label>
                    <select
                      id="ai-default-module"
                      value={defaultModuleId}
                      onChange={(e) => {
                        setDefaultModuleId(e.target.value ? Number(e.target.value) : '');
                        setDryRunResult(null);
                      }}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:border-indigo-500"
                    >
                      <option value="">None (require Module Path)</option>
                      {flatModules.map(({ node, depth }) => (
                        <option key={node.id} value={node.id}>
                          {'— '.repeat(depth)}
                          {node.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <label
                    className={`flex items-start gap-2 rounded-lg border border-slate-200 bg-white p-2 ${
                      canManageModules
                        ? 'cursor-pointer text-slate-700'
                        : 'cursor-not-allowed bg-slate-50 text-slate-400'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={canManageModules && createMissingModules}
                      disabled={!canManageModules}
                      onChange={(e) => {
                        setCreateMissingModules(e.target.checked);
                        setDryRunResult(null);
                      }}
                      className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
                    />
                    <span className="text-[11px] leading-tight">
                      <strong className="font-medium text-slate-800">
                        Create missing modules
                      </strong>
                      <span className="block text-slate-500">
                        {canManageModules
                          ? 'Auto-create folders from Module Path'
                          : 'Admin / QA Lead only'}
                      </span>
                    </span>
                  </label>
                </div>
              </div>

              {/* Checklist Header */}
              <div className="flex items-center justify-between px-1">
                <label className="inline-flex cursor-pointer items-center gap-2 font-semibold text-slate-800">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={(e) => toggleAll(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>
                    3. Review Parsed Cases ({selectedDrafts.length} of {drafts.length} selected)
                  </span>
                </label>

                <datalist id="ai-module-path-suggestions">
                  {modulePathOptions.map((opt) => (
                    <option key={opt.id} value={opt.path} />
                  ))}
                </datalist>
              </div>

              {/* Checklist Items */}
              <div className="space-y-2">
                {drafts.map((item, idx) => {
                  const isExpanded = expandedUids.has(item.uid);
                  const prioMeta = PRIORITY_META[item.priority];
                  const autoMeta = AUTOMATION_META[item.automationStatus];

                  return (
                    <div
                      key={item.uid}
                      className={`overflow-hidden rounded-xl border transition-colors ${
                        item.selected
                          ? 'border-slate-200 bg-white'
                          : 'border-slate-200/70 bg-slate-50/70 opacity-65'
                      }`}
                    >
                      <div className="flex flex-col gap-2.5 p-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="flex min-w-0 flex-1 items-start gap-2.5">
                          <input
                            type="checkbox"
                            checked={item.selected}
                            onChange={() => toggleOne(item.uid)}
                            aria-label={`Select case ${idx + 1}: ${item.title}`}
                            className="mt-1 h-3.5 w-3.5 shrink-0 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                          />
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono text-[10px] font-semibold text-slate-400">
                                #{idx + 1}
                              </span>
                              <span className="font-semibold text-slate-900">
                                {item.title || '(Untitled)'}
                              </span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${prioMeta.className}`}
                              >
                                {prioMeta.label}
                              </span>
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                                {item.type}
                              </span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${autoMeta.className}`}
                              >
                                {autoMeta.label}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
                                <span>Module Path:</span>
                                <input
                                  type="text"
                                  list="ai-module-path-suggestions"
                                  value={item.modulePath}
                                  onChange={(e) => updateModulePath(item.uid, e.target.value)}
                                  placeholder={
                                    defaultModuleId !== ''
                                      ? '(Use fallback module)'
                                      : 'e.g. Auth / Login'
                                  }
                                  className="w-56 rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-800 outline-none focus:border-indigo-500"
                                />
                              </label>

                              {item.tags.map((tag) => (
                                <span
                                  key={tag}
                                  className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600"
                                >
                                  #{tag}
                                </span>
                              ))}
                            </div>

                            {item.clientWarning && (
                              <p className="text-[11px] font-medium text-amber-700">
                                Warning: {item.clientWarning}
                              </p>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => toggleExpand(item.uid)}
                          className="inline-flex shrink-0 items-center gap-1 self-start rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
                        >
                          {isExpanded ? (
                            <ChevronDown className="h-3 w-3" />
                          ) : (
                            <ChevronRight className="h-3 w-3" />
                          )}
                          <span>
                            {item.steps.length} {item.steps.length === 1 ? 'step' : 'steps'}
                          </span>
                        </button>
                      </div>

                      {isExpanded && (
                        <div className="border-t border-slate-100 bg-slate-50/50 px-4 py-3 text-[11px]">
                          {item.preconditions && (
                            <p className="mb-2 text-slate-600">
                              <strong className="font-semibold text-slate-700">
                                Preconditions:
                              </strong>{' '}
                              {item.preconditions}
                            </p>
                          )}
                          {item.steps.length === 0 ? (
                            <p className="text-slate-400">No steps provided.</p>
                          ) : (
                            <table className="w-full border-collapse text-left">
                              <thead>
                                <tr className="border-b border-slate-200 text-slate-500">
                                  <th className="w-8 py-1 pr-2">#</th>
                                  <th className="py-1 pr-2">Action</th>
                                  <th className="py-1 pr-2">Test Data</th>
                                  <th className="py-1">Expected Result</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {item.steps.map((s, sIdx) => (
                                  <tr key={sIdx}>
                                    <td className="py-1.5 pr-2 font-mono text-slate-400">
                                      {sIdx + 1}
                                    </td>
                                    <td className="py-1.5 pr-2 text-slate-800">{s.action}</td>
                                    <td className="py-1.5 pr-2 font-mono text-slate-500">
                                      {s.testData || '—'}
                                    </td>
                                    <td className="py-1.5 text-slate-700">
                                      {s.expectedResult || '—'}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {dryRunResult && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-900">
                  {dryRunResult.isValid
                    ? `Dry Run Passed: ${dryRunResult.validRows} valid cases`
                    : 'Dry Run Found Validation Errors'}
                </span>
                {dryRunResult.modulesToCreateCount > 0 && (
                  <span className="inline-flex items-center gap-1 rounded bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                    <FolderPlus className="h-3 w-3" />
                    {dryRunResult.modulesToCreateCount} new module(s) will be created
                  </span>
                )}
              </div>
              {dryRunResult.modules.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {dryRunResult.modules.map((m) => (
                    <span
                      key={`${m.id}-${m.path}`}
                      className="rounded bg-white px-2 py-0.5 font-mono text-[11px] text-indigo-700 ring-1 ring-indigo-200"
                    >
                      + {m.path}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {submitError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-red-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          {rowErrors.length > 0 && (
            <div className="rounded-lg border border-red-200 bg-white">
              <div className="border-b border-red-100 bg-red-50 px-3 py-1.5 text-[11px] font-semibold text-red-800">
                Server Validation Errors ({rowErrors.length})
              </div>
              <ul className="max-h-36 divide-y divide-slate-100 overflow-y-auto px-3 py-1 text-[11px]">
                {rowErrors.map((err, i) => (
                  <li key={i} className="py-1 text-red-700">
                    <strong>Item {err.rowNumber > 0 ? `#${err.rowNumber}` : 'General'}</strong>
                    {err.field ? ` (${err.field})` : ''}: {err.message}
                  </li>
                ))}
              </ul>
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
              disabled={selectedDrafts.length === 0 || isCheckingDryRun || isSaving}
              onClick={() => void handleDryRun()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-white px-3.5 py-1.5 font-medium text-indigo-700 hover:bg-indigo-50 disabled:opacity-50"
            >
              {isCheckingDryRun && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Check Dry Run</span>
            </button>

            <button
              type="button"
              disabled={selectedDrafts.length === 0 || isCheckingDryRun || isSaving}
              onClick={() => void handleSaveAll()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-1.5 font-medium text-white shadow-xs hover:bg-indigo-700 disabled:opacity-50"
            >
              {isSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>
                Save All ({selectedDrafts.length})
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function parseAiBulkJson(raw: string): { items: ParsedAiCaseDraft[]; error: string | null } {
  let cleaned = raw.trim();
  const fenceMatch = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(cleaned);
  if (fenceMatch?.[1]) {
    cleaned = fenceMatch[1].trim();
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch (err) {
    return {
      items: [],
      error: `Invalid JSON: ${err instanceof Error ? err.message : 'Unable to parse.'}`,
    };
  }

  let rawArray: unknown[] | null = null;
  if (Array.isArray(parsed)) {
    rawArray = parsed;
  } else if (
    typeof parsed === 'object' &&
    parsed !== null &&
    Array.isArray((parsed as { items?: unknown }).items)
  ) {
    rawArray = (parsed as { items: unknown[] }).items;
  }

  if (!rawArray || rawArray.length === 0) {
    return {
      items: [],
      error: 'Expected a non-empty JSON array of test cases (or an object with an "items" array).',
    };
  }

  if (rawArray.length > 1000) {
    return {
      items: [],
      error: 'A single bulk import cannot exceed 1,000 test cases.',
    };
  }

  const items: ParsedAiCaseDraft[] = rawArray.map((entry, idx) => {
    const obj = (typeof entry === 'object' && entry !== null ? entry : {}) as Record<
      string,
      unknown
    >;

    const title = typeof obj.title === 'string' ? obj.title : '';
    const modulePath = typeof obj.modulePath === 'string' ? obj.modulePath : '';
    const preconditions = typeof obj.preconditions === 'string' ? obj.preconditions : '';
    const priority = normalizePriority(obj.priority);
    const type = normalizeCaseType(obj.type);
    const automationStatus = normalizeAutomation(obj.automationStatus);

    let tags: string[] = [];
    if (Array.isArray(obj.tags)) {
      tags = obj.tags.filter((t): t is string => typeof t === 'string' && t.trim().length > 0);
    } else if (typeof obj.tags === 'string') {
      tags = obj.tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
    }

    const steps: TestStepRequest[] = [];
    let stepWarning: string | null = null;
    if (Array.isArray(obj.steps)) {
      obj.steps.forEach((rawStep, sIdx) => {
        if (typeof rawStep !== 'object' || rawStep === null) return;
        const stepObj = rawStep as Record<string, unknown>;
        const action = typeof stepObj.action === 'string' ? stepObj.action.trim() : '';
        const expectedResult =
          typeof stepObj.expectedResult === 'string' ? stepObj.expectedResult.trim() : '';
        const testData =
          typeof stepObj.testData === 'string' && stepObj.testData.trim().length > 0
            ? stepObj.testData.trim()
            : null;
        if (!action) {
          stepWarning = `Step ${sIdx + 1} is missing action.`;
        }
        steps.push({ action, testData, expectedResult });
      });
    }

    let clientWarning: string | null = null;
    if (!title.trim()) {
      clientWarning = 'Title is required.';
    } else if (title.trim().length > 300) {
      clientWarning = 'Title exceeds 300 characters.';
    } else if (stepWarning) {
      clientWarning = stepWarning;
    }

    return {
      uid: `ai-${idx}-${Math.random().toString(36).slice(2, 8)}`,
      selected: true,
      modulePath,
      title,
      preconditions,
      priority,
      type,
      automationStatus,
      tags,
      steps,
      clientWarning,
    };
  });

  return { items, error: null };
}

function normalizeCompactEnum(val: unknown): string {
  return typeof val === 'string' ? val.replace(/[\s_-]+/g, '').toLowerCase() : '';
}

function normalizePriority(val: unknown): TestCasePriority {
  switch (normalizeCompactEnum(val)) {
    case 'low':
      return 'Low';
    case 'high':
      return 'High';
    case 'critical':
      return 'Critical';
    default:
      return 'Medium';
  }
}

function normalizeCaseType(val: unknown): TestCaseType {
  switch (normalizeCompactEnum(val)) {
    case 'regression':
      return 'Regression';
    case 'smoke':
      return 'Smoke';
    case 'security':
      return 'Security';
    case 'performance':
      return 'Performance';
    case 'usability':
      return 'Usability';
    default:
      return 'Functional';
  }
}

function normalizeAutomation(val: unknown): AutomationStatus {
  switch (normalizeCompactEnum(val)) {
    case 'automated':
      return 'Automated';
    case 'tobeautomated':
      return 'ToBeAutomated';
    default:
      return 'Manual';
  }
}
