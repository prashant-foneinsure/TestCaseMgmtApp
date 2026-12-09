import {
  AlertCircle,
  Archive,
  ArrowLeft,
  ArrowRight,
  Ban,
  Camera,
  CheckCircle2,
  ClipboardPaste,
  Clock,
  FolderOpen,
  ImagePlus,
  Loader2,
  Lock,
  Paperclip,
  RotateCcw,
  Save,
  Search,
  Server,
  SkipForward,
  Trash2,
  Upload,
  User,
  XCircle,
  ZoomIn,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent as ReactClipboardEvent,
} from 'react';
import { ApiError } from '../../api/client';
import { getProjectMembersApi } from '../../api/projectMembers';
import { unlinkTestRunItemBugApi } from '../../api/testRunItemBugs';
import {
  deleteAttachmentApi,
  getTestRunByIdApi,
  updateTestRunApi,
  updateTestRunItemResultApi,
  uploadTestRunItemAttachmentApi,
} from '../../api/testRuns';
import { getWorkItemsApi } from '../../api/workItems';
import type {
  ProjectDto,
  ProjectMemberDto,
  TestRunAttachmentDto,
  TestRunDetailDto,
  TestRunItemDto,
  TestRunItemStatus,
  TestRunStatus,
  WorkItemDetailDto,
  WorkItemSummaryDto,
} from '../../types/api';
import { toLinkedWorkItemSummary } from '../../utils/bugReport';
import { PRIORITY_META } from '../../utils/testCaseBadges';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  calculateRunMetrics,
  formatBytes,
  formatRunDateTime,
  MAX_ATTACHMENT_BYTES,
  parseSnapshotSteps,
  RUN_ITEM_STATUS_META,
  RUN_ITEM_STATUS_OPTIONS,
  RUN_STATUS_META,
} from '../../utils/testRunBadges';
import { DeleteWorkItemModal } from '../work-items/DeleteWorkItemModal';
import { WorkItemDrawer } from '../work-items/WorkItemDrawer';
import { AuthenticatedAttachmentImage } from './AuthenticatedAttachmentImage';
import { CreateOrLinkBugModal } from './CreateOrLinkBugModal';
import { DeleteTestRunModal } from './DeleteTestRunModal';
import { LinkedBugPill } from './LinkedBugPill';
import { RunItemBugPanel } from './RunItemBugPanel';
import { RunProgressBar } from './RunProgressBar';
import { ScreenshotLightboxModal } from './ScreenshotLightboxModal';

interface TestRunExecutionViewProps {
  project: ProjectDto;
  runId: number;
  canExecuteTestRuns: boolean;
  canDeleteTestRuns: boolean;
  canManageTestRunBugs: boolean;
  canDeleteWorkItems: boolean;
  onBackToList: () => void;
  onShowToast: (message: string, tone?: 'success' | 'warning' | 'error') => void;
}

type StatusFilter = 'All' | TestRunItemStatus;

const STATUS_FILTER_ORDER: StatusFilter[] = [
  'All',
  'Untested',
  'Passed',
  'Failed',
  'Blocked',
  'Skipped',
];

function getItemStatusIcon(status: TestRunItemStatus) {
  switch (status) {
    case 'Passed':
      return CheckCircle2;
    case 'Failed':
      return XCircle;
    case 'Blocked':
      return Ban;
    case 'Skipped':
      return SkipForward;
    case 'Untested':
      return Clock;
  }
}

function getExtensionForMime(mimeType: string): string {
  switch (mimeType) {
    case 'image/png':
      return 'png';
    case 'image/jpeg':
      return 'jpg';
    case 'image/webp':
      return 'webp';
    default:
      return 'png';
  }
}

export function TestRunExecutionView({
  project,
  runId,
  canExecuteTestRuns,
  canDeleteTestRuns,
  canManageTestRunBugs,
  canDeleteWorkItems,
  onBackToList,
  onShowToast,
}: TestRunExecutionViewProps) {
  const [run, setRun] = useState<TestRunDetailDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedItemId, setSelectedItemId] = useState<number | null>(null);

  const [commentDraft, setCommentDraft] = useState('');
  const [isSavingResult, setIsSavingResult] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const [isUpdatingRunStatus, setIsUpdatingRunStatus] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  const [isUploadingAttachment, setIsUploadingAttachment] = useState(false);
  const [deletingAttachmentId, setDeletingAttachmentId] = useState<number | null>(null);
  const [lightboxAttachment, setLightboxAttachment] = useState<TestRunAttachmentDto | null>(
    null,
  );

  const [members, setMembers] = useState<ProjectMemberDto[]>([]);
  const [workItemCatalog, setWorkItemCatalog] = useState<WorkItemSummaryDto[]>([]);
  const [bugModalItem, setBugModalItem] = useState<TestRunItemDto | null>(null);
  const [unlinkingBugItemId, setUnlinkingBugItemId] = useState<number | null>(null);
  const [justFailedItemId, setJustFailedItemId] = useState<number | null>(null);
  const [drawerWorkItemId, setDrawerWorkItemId] = useState<number | null>(null);
  const [deleteWorkItemTarget, setDeleteWorkItemTarget] = useState<{
    id: number;
    workItemKey: string;
    title: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadRun = useCallback(
    async (signal?: AbortSignal) => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const data = await getTestRunByIdApi(runId, signal);
        if (data.projectId !== project.id) {
          setLoadError('This test run does not belong to the selected project.');
          setRun(null);
          return;
        }
        setRun(data);
        setSelectedItemId((prev) => {
          if (prev !== null && data.items.some((item) => item.id === prev)) {
            return prev;
          }
          return data.items[0]?.id ?? null;
        });
      } catch (err) {
        if (signal?.aborted) return;
        setLoadError(err instanceof ApiError ? err.message : 'Unable to load test run.');
      } finally {
        if (!signal?.aborted) {
          setIsLoading(false);
        }
      }
    },
    [project.id, runId],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadRun(controller.signal);
    return () => controller.abort();
  }, [loadRun]);

  useEffect(() => {
    const controller = new AbortController();
    getProjectMembersApi(project.id, controller.signal)
      .then((list) => {
        if (!controller.signal.aborted) {
          setMembers(list);
        }
      })
      .catch(() => {
        // Non-fatal fallback
      });

    getWorkItemsApi(project.id, {}, controller.signal)
      .then((list) => {
        if (!controller.signal.aborted) {
          setWorkItemCatalog(list);
        }
      })
      .catch(() => {
        // Non-fatal fallback
      });

    return () => controller.abort();
  }, [project.id]);

  const selectedItem = useMemo(
    () => run?.items.find((item) => item.id === selectedItemId) ?? null,
    [run, selectedItemId],
  );

  useEffect(() => {
    setCommentDraft(selectedItem?.comment ?? '');
    setActionError(null);
  }, [selectedItem?.id, selectedItem?.comment]);

  useEffect(() => {
    setJustFailedItemId(null);
  }, [selectedItemId]);

  const isRunReadOnly = !canExecuteTestRuns || run?.status === 'Archived';

  const filteredItems = useMemo(() => {
    if (!run) return [];
    const term = searchQuery.trim().toLowerCase();
    return run.items.filter((item) => {
      if (statusFilter !== 'All' && item.status !== statusFilter) {
        return false;
      }
      if (!term) return true;
      return (
        item.caseKeySnapshot.toLowerCase().includes(term) ||
        item.titleSnapshot.toLowerCase().includes(term) ||
        item.modulePathSnapshot.toLowerCase().includes(term)
      );
    });
  }, [run, searchQuery, statusFilter]);

  const groupedItems = useMemo(() => {
    const groups: { modulePath: string; items: TestRunItemDto[] }[] = [];
    const indexByPath = new Map<string, number>();

    for (const item of filteredItems) {
      const modulePath = item.modulePathSnapshot || 'Unassigned Module';
      const existingIndex = indexByPath.get(modulePath);
      if (existingIndex === undefined) {
        indexByPath.set(modulePath, groups.length);
        groups.push({ modulePath, items: [item] });
      } else {
        groups[existingIndex].items.push(item);
      }
    }

    return groups;
  }, [filteredItems]);

  const statusCounts = useMemo(() => {
    const counts: Record<StatusFilter, number> = {
      All: run?.items.length ?? 0,
      Untested: 0,
      Passed: 0,
      Failed: 0,
      Blocked: 0,
      Skipped: 0,
    };
    if (run) {
      for (const item of run.items) {
        counts[item.status] += 1;
      }
    }
    return counts;
  }, [run]);

  function updateItemInState(updatedItem: TestRunItemDto) {
    setRun((prev) => {
      if (!prev) return prev;
      const nextItems = prev.items.map((item) =>
        item.id === updatedItem.id ? updatedItem : item,
      );
      return {
        ...prev,
        items: nextItems,
        metrics: calculateRunMetrics(nextItems),
      };
    });
  }

  async function handleSaveResult(nextStatus: TestRunItemStatus) {
    if (!selectedItem || isRunReadOnly || isSavingResult) return;
    setIsSavingResult(true);
    setActionError(null);
    try {
      const updated = await updateTestRunItemResultApi(selectedItem.id, {
        status: nextStatus,
        comment: commentDraft.trim() || null,
      });
      updateItemInState(updated);
      setCommentDraft(updated.comment ?? '');
      if (nextStatus === 'Failed' && !updated.linkedWorkItem) {
        setJustFailedItemId(updated.id);
      } else {
        setJustFailedItemId(null);
      }
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Failed to save result.');
    } finally {
      setIsSavingResult(false);
    }
  }

  async function handleUnlinkBug(item: TestRunItemDto) {
    if (!canManageTestRunBugs || unlinkingBugItemId !== null) return;
    const oldKey = item.linkedWorkItem?.workItemKey;
    setUnlinkingBugItemId(item.id);
    setActionError(null);
    try {
      await unlinkTestRunItemBugApi(item.id);
      updateItemInState({ ...item, linkedWorkItem: null });
      onShowToast(
        oldKey
          ? `Unlinked ${oldKey} from ${item.caseKeySnapshot}.`
          : `Unlinked bug from ${item.caseKeySnapshot}.`,
      );
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Failed to unlink bug.');
    } finally {
      setUnlinkingBugItemId(null);
    }
  }

  function syncLinkedWorkItemDetails(detail: WorkItemDetailDto) {
    const summary = toLinkedWorkItemSummary(detail);
    setRun((prev) => {
      if (!prev) return prev;
      let changed = false;
      const nextItems = prev.items.map((item) => {
        if (item.linkedWorkItem?.id === detail.id) {
          changed = true;
          return { ...item, linkedWorkItem: summary };
        }
        return item;
      });
      return changed ? { ...prev, items: nextItems } : prev;
    });
  }

  function clearDeletedWorkItemLinks(workItemId: number) {
    setRun((prev) => {
      if (!prev) return prev;
      let changed = false;
      const nextItems = prev.items.map((item) => {
        if (item.linkedWorkItem?.id === workItemId) {
          changed = true;
          return { ...item, linkedWorkItem: null };
        }
        return item;
      });
      return changed ? { ...prev, items: nextItems } : prev;
    });
  }

  async function handleSaveCommentOnly() {
    if (!selectedItem || isRunReadOnly || isSavingResult) return;
    await handleSaveResult(selectedItem.status);
    onShowToast(`Saved comment for ${selectedItem.caseKeySnapshot}.`);
  }

  function handleSelectNextUntested() {
    if (!run) return;
    const pool = filteredItems.length > 0 ? filteredItems : run.items;
    const currentIndex = pool.findIndex((i) => i.id === selectedItemId);
    const orderedAfter =
      currentIndex >= 0
        ? [...pool.slice(currentIndex + 1), ...pool.slice(0, currentIndex)]
        : pool;
    const nextUntested = orderedAfter.find((i) => i.status === 'Untested');
    if (nextUntested) {
      setSelectedItemId(nextUntested.id);
    } else {
      onShowToast('No remaining untested cases in this view.');
    }
  }

  async function handleRunStatusChange(nextStatus: TestRunStatus) {
    if (!run || !canExecuteTestRuns || isUpdatingRunStatus) return;
    setIsUpdatingRunStatus(true);
    setActionError(null);
    try {
      const summary = await updateTestRunApi(run.id, {
        name: run.name,
        description: run.description,
        environment: run.environment,
        status: nextStatus,
      });
      setRun((prev) =>
        prev
          ? {
              ...prev,
              status: summary.status,
              completedAt: summary.completedAt,
            }
          : prev,
      );
      onShowToast(`Marked run as ${RUN_STATUS_META[nextStatus].label}.`);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Failed to update run status.');
    } finally {
      setIsUpdatingRunStatus(false);
    }
  }

  const uploadImageFiles = useCallback(
    async (files: File[]) => {
      if (!selectedItem || isRunReadOnly || files.length === 0) return;

      const validFiles: File[] = [];
      for (const file of files) {
        const normalizedType = file.type.toLowerCase();
        if (
          !ALLOWED_IMAGE_MIME_TYPES.includes(
            normalizedType as (typeof ALLOWED_IMAGE_MIME_TYPES)[number],
          )
        ) {
          setActionError(
            `Unsupported file type "${file.type || 'unknown'}". Only PNG, JPEG, and WebP images are allowed.`,
          );
          return;
        }
        if (file.size <= 0) {
          setActionError('Cannot upload an empty image file.');
          return;
        }
        if (file.size > MAX_ATTACHMENT_BYTES) {
          setActionError(
            `"${file.name || 'Image'}" exceeds the 10 MB upload limit (${formatBytes(file.size)}).`,
          );
          return;
        }
        validFiles.push(file);
      }

      setIsUploadingAttachment(true);
      setActionError(null);
      try {
        const uploaded: TestRunAttachmentDto[] = [];
        for (const file of validFiles) {
          const dto = await uploadTestRunItemAttachmentApi(selectedItem.id, file);
          uploaded.push(dto);
        }

        setRun((prev) => {
          if (!prev) return prev;
          const nextItems = prev.items.map((item) =>
            item.id === selectedItem.id
              ? { ...item, attachments: [...item.attachments, ...uploaded] }
              : item,
          );
          return { ...prev, items: nextItems };
        });

        onShowToast(
          uploaded.length === 1
            ? `Uploaded "${uploaded[0].originalFileName}".`
            : `Uploaded ${uploaded.length} screenshots.`,
        );
      } catch (err) {
        setActionError(err instanceof ApiError ? err.message : 'Failed to upload screenshot.');
      } finally {
        setIsUploadingAttachment(false);
      }
    },
    [isRunReadOnly, onShowToast, selectedItem],
  );

  function handleFileInputChange(e: ChangeEvent<HTMLInputElement>) {
    const fileList = e.target.files;
    if (fileList && fileList.length > 0) {
      void uploadImageFiles(Array.from(fileList));
    }
    e.target.value = '';
  }

  const extractClipboardImages = useCallback((clipboardData: DataTransfer | null): File[] => {
    if (!clipboardData?.items) return [];
    const images: File[] = [];
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');

    for (let i = 0; i < clipboardData.items.length; i += 1) {
      const item = clipboardData.items[i];
      if (
        item.kind === 'file' &&
        ALLOWED_IMAGE_MIME_TYPES.includes(
          item.type.toLowerCase() as (typeof ALLOWED_IMAGE_MIME_TYPES)[number],
        )
      ) {
        const blob = item.getAsFile();
        if (blob) {
          const ext = getExtensionForMime(item.type.toLowerCase());
          const fileName =
            blob.name && blob.name !== 'image.png'
              ? blob.name
              : `clipboard-${stamp}-${i + 1}.${ext}`;
          images.push(new File([blob], fileName, { type: item.type.toLowerCase() }));
        }
      }
    }
    return images;
  }, []);

  // Support Ctrl+V anywhere in the execution workspace when an item is selected and no modal is open.
  useEffect(() => {
    function handleWindowPaste(e: ClipboardEvent) {
      if (!selectedItem || isRunReadOnly || lightboxAttachment || showDeleteModal) {
        return;
      }
      const images = extractClipboardImages(e.clipboardData);
      if (images.length > 0) {
        e.preventDefault();
        void uploadImageFiles(images);
      }
    }

    window.addEventListener('paste', handleWindowPaste);
    return () => window.removeEventListener('paste', handleWindowPaste);
  }, [
    extractClipboardImages,
    isRunReadOnly,
    lightboxAttachment,
    selectedItem,
    showDeleteModal,
    uploadImageFiles,
  ]);

  function handlePasteZonePaste(e: ReactClipboardEvent<HTMLDivElement>) {
    const images = extractClipboardImages(e.clipboardData);
    if (images.length > 0) {
      e.preventDefault();
      e.stopPropagation();
      void uploadImageFiles(images);
    }
  }

  async function handleDeleteAttachment(attachmentId: number) {
    if (!selectedItem || isRunReadOnly || deletingAttachmentId !== null) return;
    setDeletingAttachmentId(attachmentId);
    setActionError(null);
    try {
      await deleteAttachmentApi(attachmentId);
      setRun((prev) => {
        if (!prev) return prev;
        const nextItems = prev.items.map((item) =>
          item.id === selectedItem.id
            ? {
                ...item,
                attachments: item.attachments.filter((a) => a.id !== attachmentId),
              }
            : item,
        );
        return { ...prev, items: nextItems };
      });
      if (lightboxAttachment?.id === attachmentId) {
        setLightboxAttachment(null);
      }
      onShowToast('Removed screenshot attachment.');
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Failed to delete attachment.');
    } finally {
      setDeletingAttachmentId(null);
    }
  }

  if (isLoading) {
    return (
      <div className="flex min-w-0 flex-1 items-center justify-center bg-slate-50 text-xs text-slate-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-indigo-600" />
        <span>Loading test run...</span>
      </div>
    );
  }

  if (loadError || !run) {
    return (
      <div className="flex min-w-0 flex-1 items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md rounded-xl border border-red-200 bg-white p-6 text-center shadow-xs">
          <AlertCircle className="mx-auto mb-2 h-6 w-6 text-red-600" />
          <h2 className="text-sm font-semibold text-slate-900">Cannot open test run</h2>
          <p className="mt-1 text-xs text-slate-500">{loadError ?? 'Test run not found.'}</p>
          <button
            type="button"
            onClick={onBackToList}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Test Runs</span>
          </button>
        </div>
      </div>
    );
  }

  const runStatusMeta = RUN_STATUS_META[run.status];
  const snapshotSteps = selectedItem ? parseSnapshotSteps(selectedItem) : [];
  const isCommentDirty = selectedItem ? (selectedItem.comment ?? '') !== commentDraft : false;

  return (
    <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-slate-50">
      {/* Execution Header */}
      <div className="shrink-0 border-b border-slate-200 bg-white px-5 py-3.5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onBackToList}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Test Runs</span>
              </button>
              <h1 className="truncate text-sm font-semibold text-slate-900">{run.name}</h1>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${runStatusMeta.badgeClass}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${runStatusMeta.dotClass}`} />
                {runStatusMeta.label}
              </span>
              {run.environment && (
                <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                  <Server className="h-3 w-3 text-slate-500" />
                  {run.environment}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-0.5 text-[11px] text-slate-500">
              <span>Created by {run.createdByName}</span>
              <span>Started {formatRunDateTime(run.createdAt)}</span>
              {run.completedAt && <span>Completed {formatRunDateTime(run.completedAt)}</span>}
              {run.description && <span className="text-slate-600">• {run.description}</span>}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {canExecuteTestRuns && run.status === 'InProgress' && (
              <button
                type="button"
                disabled={isUpdatingRunStatus}
                onClick={() => void handleRunStatusChange('Completed')}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-emerald-700 disabled:opacity-60"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Mark Completed</span>
              </button>
            )}

            {canExecuteTestRuns && run.status === 'Completed' && (
              <button
                type="button"
                disabled={isUpdatingRunStatus}
                onClick={() => void handleRunStatusChange('InProgress')}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reopen Run</span>
              </button>
            )}

            {canExecuteTestRuns && run.status !== 'Archived' && (
              <button
                type="button"
                disabled={isUpdatingRunStatus}
                onClick={() => void handleRunStatusChange('Archived')}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-60"
              >
                <Archive className="h-3.5 w-3.5" />
                <span>Archive</span>
              </button>
            )}

            {canDeleteTestRuns && (
              <button
                type="button"
                onClick={() => setShowDeleteModal(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-600 hover:border-red-200 hover:bg-red-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete</span>
              </button>
            )}
          </div>
        </div>

        <div className="mt-3">
          <RunProgressBar
            total={run.metrics.total}
            passed={run.metrics.passed}
            failed={run.metrics.failed}
            blocked={run.metrics.blocked}
            skipped={run.metrics.skipped}
            untested={run.metrics.untested}
            passRate={run.metrics.passRate}
            compact
          />
        </div>

        {isRunReadOnly && (
          <div className="mt-2.5 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] font-medium text-amber-800">
            <Lock className="h-3.5 w-3.5 shrink-0" />
            <span>
              {run.status === 'Archived'
                ? 'This test run is archived. Execution results and attachments are read-only.'
                : project.effectiveRole === 'Developer'
                  ? 'You have Developer (read-only) access to test runs. Execution results and attachments are read-only.'
                  : 'You have Viewer access on this project. Execution results and attachments are read-only.'}
            </span>
          </div>
        )}
      </div>

      {/* Split Workspace */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left Pane: Run Items */}
        <aside className="flex w-96 shrink-0 flex-col border-r border-slate-200 bg-white">
          <div className="space-y-2 border-b border-slate-200 p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter by key, title, or module..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap gap-1">
              {STATUS_FILTER_ORDER.map((status) => {
                const isActive = statusFilter === status;
                return (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setStatusFilter(status)}
                    className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                      isActive
                        ? 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200'
                        : 'bg-slate-100/70 text-slate-600 hover:bg-slate-200/70'
                    }`}
                  >
                    {status === 'All' ? 'All' : RUN_ITEM_STATUS_META[status].label} (
                    {statusCounts[status]})
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
            {groupedItems.length === 0 ? (
              <div className="px-4 py-12 text-center text-xs text-slate-500">
                No test cases match the current filter.
              </div>
            ) : (
              groupedItems.map((group) => (
                <div key={group.modulePath}>
                  <div className="sticky top-0 z-10 flex items-center gap-1.5 border-y border-slate-200/80 bg-slate-100/95 px-3 py-1.5 text-[11px] font-semibold text-slate-600 backdrop-blur-xs">
                    <FolderOpen className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                    <span className="truncate" title={group.modulePath}>
                      {group.modulePath}
                    </span>
                    <span className="ml-auto shrink-0 text-[10px] font-medium text-slate-500 tabular-nums">
                      {group.items.length}
                    </span>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {group.items.map((item) => {
                      const isSelected = item.id === selectedItemId;
                      const itemStatusMeta = RUN_ITEM_STATUS_META[item.status];
                      const priorityMeta = PRIORITY_META[item.prioritySnapshot];

                      return (
                        <div
                          key={item.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => setSelectedItemId(item.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setSelectedItemId(item.id);
                            }
                          }}
                          className={`flex w-full cursor-pointer flex-col gap-1 px-3 py-2.5 text-left transition-colors focus:outline-none ${
                            isSelected
                              ? 'bg-indigo-50/80 ring-1 ring-inset ring-indigo-200'
                              : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-1.5">
                              <span
                                className={`h-2 w-2 shrink-0 rounded-full ${priorityMeta.dotClass}`}
                                title={`Priority: ${priorityMeta.label}`}
                              />
                              <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700">
                                {item.caseKeySnapshot}
                              </span>
                            </div>

                            <div className="flex shrink-0 items-center gap-1.5">
                              {item.attachments.length > 0 && (
                                <span
                                  className="inline-flex items-center gap-0.5 text-[10px] font-medium text-slate-500"
                                  title={`${item.attachments.length} attachment(s)`}
                                >
                                  <Paperclip className="h-3 w-3" />
                                  {item.attachments.length}
                                </span>
                              )}
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${itemStatusMeta.badgeClass}`}
                              >
                                {itemStatusMeta.label}
                              </span>
                            </div>
                          </div>

                          <div className="line-clamp-2 text-xs font-medium text-slate-800">
                            {item.titleSnapshot}
                          </div>

                          {item.linkedWorkItem && (
                            <div className="mt-0.5 flex items-center">
                              <LinkedBugPill
                                workItem={item.linkedWorkItem}
                                variant="compact"
                                onOpen={(id) => setDrawerWorkItemId(id)}
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        </aside>

        {/* Right Pane: Selected Item Snapshot & Runner */}
        <main className="tcm-scroll min-w-0 flex-1 overflow-y-auto p-5">
          {!selectedItem ? (
            <div className="flex h-full items-center justify-center text-xs text-slate-500">
              Select a test case from the left pane to inspect its snapshot and record results.
            </div>
          ) : (
            <div className="mx-auto max-w-4xl space-y-4">
              {actionError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{actionError}</span>
                </div>
              )}

              {/* Execution Controls Card */}
              <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <h2 className="text-xs font-semibold tracking-wide text-slate-900 uppercase">
                      Execution Result
                    </h2>
                    {selectedItem.executedByName ? (
                      <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500">
                        <User className="h-3 w-3" />
                        <span>
                          Last updated by <strong>{selectedItem.executedByName}</strong> on{' '}
                          {formatRunDateTime(selectedItem.executedAt)}
                        </span>
                      </p>
                    ) : (
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        Not yet executed in this run.
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={handleSelectNextUntested}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                  >
                    <span>Next Untested</span>
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>

                {/* One-click Status Buttons */}
                <div className="mt-3 flex flex-wrap gap-2">
                  {RUN_ITEM_STATUS_OPTIONS.map((status) => {
                    const meta = RUN_ITEM_STATUS_META[status];
                    const Icon = getItemStatusIcon(status);
                    const isActive = selectedItem.status === status;

                    return (
                      <button
                        key={status}
                        type="button"
                        disabled={isRunReadOnly || isSavingResult}
                        onClick={() => void handleSaveResult(status)}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-60 ${
                          isActive ? meta.activeButtonClass : meta.idleButtonClass
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span>{meta.shortActionLabel}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Execution Comment */}
                <div className="mt-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="execution-comment"
                      className="text-xs font-medium text-slate-700"
                    >
                      Execution Comment
                    </label>
                    {isSavingResult && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-indigo-600">
                        <Loader2 className="h-3 w-3 animate-spin" />
                        Saving...
                      </span>
                    )}
                  </div>
                  <textarea
                    id="execution-comment"
                    rows={3}
                    maxLength={4000}
                    disabled={isRunReadOnly}
                    value={commentDraft}
                    onChange={(e) => setCommentDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !isRunReadOnly) {
                        e.preventDefault();
                        void handleSaveCommentOnly();
                      }
                    }}
                    placeholder={
                      isRunReadOnly
                        ? 'No execution comment recorded.'
                        : 'Record actual observations, defect IDs, or environment notes... (Ctrl+Enter to save)'
                    }
                    className="w-full resize-y rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none disabled:bg-slate-50 disabled:text-slate-600"
                  />

                  {!isRunReadOnly && (
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] text-slate-400">
                        Status clicks automatically save the comment above.
                      </span>
                      <button
                        type="button"
                        disabled={!isCommentDirty || isSavingResult}
                        onClick={() => void handleSaveCommentOnly()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Save className="h-3.5 w-3.5" />
                        <span>Save Comment</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Fail-to-Bug Traceability Panel */}
                <RunItemBugPanel
                  item={selectedItem}
                  canManageTestRunBugs={canManageTestRunBugs}
                  isUnlinking={unlinkingBugItemId === selectedItem.id}
                  highlight={justFailedItemId === selectedItem.id}
                  onOpenWorkItem={(workItemId) => setDrawerWorkItemId(workItemId)}
                  onOpenBugModal={() => {
                    setJustFailedItemId(null);
                    setBugModalItem(selectedItem);
                  }}
                  onUnlink={() => void handleUnlinkBug(selectedItem)}
                />
              </section>

              {/* Frozen Snapshot Details */}
              <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-800">
                        {selectedItem.caseKeySnapshot}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          PRIORITY_META[selectedItem.prioritySnapshot].className
                        }`}
                      >
                        {PRIORITY_META[selectedItem.prioritySnapshot].label}
                      </span>
                      <span
                        className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 ring-1 ring-indigo-200"
                        title="Frozen snapshot captured when this test run was created"
                      >
                        <Lock className="h-3 w-3" />
                        Run Snapshot
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      {selectedItem.titleSnapshot}
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Module Path: <span className="font-medium text-slate-700">{selectedItem.modulePathSnapshot}</span>
                    </p>
                  </div>
                </div>

                {selectedItem.preconditionsSnapshot && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <div className="mb-1 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                      Preconditions (Snapshot)
                    </div>
                    <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-700">
                      {selectedItem.preconditionsSnapshot}
                    </p>
                  </div>
                )}

                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <h4 className="text-xs font-semibold tracking-wide text-slate-700 uppercase">
                      Test Steps Snapshot ({snapshotSteps.length})
                    </h4>
                    <span className="text-[11px] text-slate-400">
                      Frozen at run creation
                    </span>
                  </div>

                  {snapshotSteps.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-xs text-slate-500">
                      No steps were defined in this test case snapshot.
                    </div>
                  ) : (
                    <div className="overflow-hidden rounded-lg border border-slate-200">
                      <table className="w-full border-collapse text-left text-xs">
                        <thead className="bg-slate-50 text-[11px] font-semibold text-slate-600">
                          <tr>
                            <th className="w-10 border-b border-slate-200 px-3 py-2">#</th>
                            <th className="border-b border-slate-200 px-3 py-2">Action</th>
                            <th className="border-b border-slate-200 px-3 py-2">Test Data</th>
                            <th className="border-b border-slate-200 px-3 py-2">Expected Result</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 bg-white">
                          {snapshotSteps.map((step) => (
                            <tr key={step.stepNumber} className="align-top">
                              <td className="px-3 py-2.5 font-mono text-[11px] font-semibold text-slate-500">
                                {step.stepNumber}
                              </td>
                              <td className="px-3 py-2.5 whitespace-pre-wrap text-slate-800">
                                {step.action}
                              </td>
                              <td className="px-3 py-2.5 whitespace-pre-wrap text-slate-600">
                                {step.testData || <span className="text-slate-400">—</span>}
                              </td>
                              <td className="px-3 py-2.5 whitespace-pre-wrap text-slate-800">
                                {step.expectedResult || <span className="text-slate-400">—</span>}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </section>

              {/* Screenshot & Image Evidence */}
              <section
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3"
                onPaste={handlePasteZonePaste}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Camera className="h-4 w-4 text-indigo-600" />
                    <h4 className="text-xs font-semibold tracking-wide text-slate-900 uppercase">
                      Screenshot Evidence ({selectedItem.attachments.length})
                    </h4>
                  </div>

                  {!isRunReadOnly && (
                    <div className="flex items-center gap-2">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        multiple
                        onChange={handleFileInputChange}
                        className="hidden"
                      />
                      <button
                        type="button"
                        disabled={isUploadingAttachment}
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100 disabled:opacity-60"
                      >
                        {isUploadingAttachment ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            <span>Uploading...</span>
                          </>
                        ) : (
                          <>
                            <Upload className="h-3.5 w-3.5" />
                            <span>Upload Image</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>

                {!isRunReadOnly && (
                  <div
                    tabIndex={0}
                    onClick={() => fileInputRef.current?.click()}
                    className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-slate-50/70 px-4 py-4 text-center transition-colors hover:border-indigo-300 hover:bg-indigo-50/30 focus:border-indigo-500 focus:outline-none"
                  >
                    <div className="flex items-center gap-2 text-xs font-medium text-slate-700">
                      <ClipboardPaste className="h-4 w-4 text-indigo-600" />
                      <span>
                        Press <kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[10px]">Ctrl+V</kbd> anywhere here to paste a clipboard screenshot, or click to browse
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Supports PNG, JPEG, and WebP up to 10 MB. Stored securely behind authenticated API.
                    </p>
                  </div>
                )}

                {selectedItem.attachments.length === 0 ? (
                  <div className="flex items-center justify-center gap-2 rounded-lg border border-slate-100 bg-slate-50/50 py-5 text-xs text-slate-500">
                    <ImagePlus className="h-4 w-4 text-slate-400" />
                    <span>No screenshots attached to this test case yet.</span>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {selectedItem.attachments.map((att) => (
                      <div
                        key={att.id}
                        className="group overflow-hidden rounded-lg border border-slate-200 bg-slate-50 transition-colors hover:border-indigo-300"
                      >
                        <button
                          type="button"
                          onClick={() => setLightboxAttachment(att)}
                          className="relative block h-40 w-full overflow-hidden bg-slate-100"
                          title="Click to enlarge"
                        >
                          <AuthenticatedAttachmentImage
                            attachmentId={att.id}
                            alt={att.originalFileName}
                            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                          />
                          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-slate-900/0 opacity-0 transition-all group-hover:bg-slate-900/25 group-hover:opacity-100">
                            <span className="inline-flex items-center gap-1 rounded-full bg-slate-900/80 px-2.5 py-1 text-[11px] font-medium text-white shadow-sm">
                              <ZoomIn className="h-3.5 w-3.5" />
                              Preview
                            </span>
                          </div>
                        </button>

                        <div className="flex items-center justify-between gap-2 border-t border-slate-200 bg-white px-2.5 py-2">
                          <div className="min-w-0">
                            <div
                              className="truncate text-[11px] font-medium text-slate-800"
                              title={att.originalFileName}
                            >
                              {att.originalFileName}
                            </div>
                            <div className="truncate text-[10px] text-slate-500">
                              {formatBytes(att.sizeBytes)} • {att.uploadedByName}
                            </div>
                          </div>

                          {!isRunReadOnly && (
                            <button
                              type="button"
                              disabled={deletingAttachmentId === att.id}
                              onClick={() => void handleDeleteAttachment(att.id)}
                              className="shrink-0 rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                              title="Delete screenshot"
                              aria-label={`Delete ${att.originalFileName}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}
        </main>
      </div>

      {lightboxAttachment && (
        <ScreenshotLightboxModal
          attachment={lightboxAttachment}
          canDelete={!isRunReadOnly}
          isDeleting={deletingAttachmentId === lightboxAttachment.id}
          onClose={() => setLightboxAttachment(null)}
          onDelete={(id) => void handleDeleteAttachment(id)}
        />
      )}

      {bugModalItem && (
        <CreateOrLinkBugModal
          projectId={project.id}
          run={run}
          item={bugModalItem}
          members={members}
          workItemCatalog={workItemCatalog}
          onClose={() => setBugModalItem(null)}
          onLinked={(updatedItem) => {
            updateItemInState(updatedItem);
            setBugModalItem(null);
            onShowToast(
              updatedItem.linkedWorkItem
                ? `Linked ${updatedItem.linkedWorkItem.workItemKey} to ${updatedItem.caseKeySnapshot}.`
                : `Linked bug to ${updatedItem.caseKeySnapshot}.`,
            );
          }}
          onCreated={(created) => {
            const targetItemId = bugModalItem.id;
            setRun((prev) => {
              if (!prev) return prev;
              const nextItems = prev.items.map((it) =>
                it.id === targetItemId
                  ? { ...it, linkedWorkItem: toLinkedWorkItemSummary(created) }
                  : it,
              );
              return { ...prev, items: nextItems };
            });
            getWorkItemsApi(project.id, {})
              .then((list) => setWorkItemCatalog(list))
              .catch(() => {
                // Non-fatal background refresh
              });
            onShowToast(`Created and linked ${created.workItemKey}.`);
          }}
          onOpenWorkItem={(workItemId) => {
            setBugModalItem(null);
            setDrawerWorkItemId(workItemId);
          }}
        />
      )}

      {drawerWorkItemId !== null && (
        <WorkItemDrawer
          projectId={project.id}
          mode={{ kind: 'edit', workItemId: drawerWorkItemId }}
          members={members}
          parentCandidates={workItemCatalog}
          canEditWorkItems={canManageTestRunBugs}
          canDeleteWorkItems={canDeleteWorkItems}
          isModalOpenAbove={Boolean(deleteWorkItemTarget)}
          onClose={() => setDrawerWorkItemId(null)}
          onOpenWorkItem={(id) => setDrawerWorkItemId(id)}
          onCreateChild={() => {
            onShowToast('Open the Issues pillar to create child work items.', 'warning');
          }}
          onCreated={(created) => {
            syncLinkedWorkItemDetails(created);
          }}
          onUpdated={(updated) => {
            syncLinkedWorkItemDetails(updated);
          }}
          onCommentCountChanged={() => {
            // Comment count is not displayed on compact run pills
          }}
          onRequestDelete={(wi) => setDeleteWorkItemTarget(wi)}
          onShowToast={onShowToast}
        />
      )}

      {deleteWorkItemTarget && (
        <DeleteWorkItemModal
          workItem={deleteWorkItemTarget}
          onClose={() => setDeleteWorkItemTarget(null)}
          onDeleted={() => {
            const deletedId = deleteWorkItemTarget.id;
            const deletedKey = deleteWorkItemTarget.workItemKey;
            setDeleteWorkItemTarget(null);
            setDrawerWorkItemId(null);
            clearDeletedWorkItemLinks(deletedId);
            onShowToast(`Deleted ${deletedKey}.`);
          }}
        />
      )}

      {showDeleteModal && (
        <DeleteTestRunModal
          testRun={{
            id: run.id,
            name: run.name,
            total: run.metrics.total,
          }}
          onClose={() => setShowDeleteModal(false)}
          onDeleted={() => {
            setShowDeleteModal(false);
            onShowToast(`Deleted test run "${run.name}".`);
            onBackToList();
          }}
        />
      )}
    </div>
  );
}
