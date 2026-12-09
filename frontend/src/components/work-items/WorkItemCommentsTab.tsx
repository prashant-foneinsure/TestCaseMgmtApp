import {
  AlertCircle,
  Loader2,
  MessageSquare,
  Pencil,
  Send,
  Trash2,
} from 'lucide-react';
import {
  useEffect,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { ApiError } from '../../api/client';
import {
  createWorkItemCommentApi,
  deleteWorkItemCommentApi,
  getWorkItemCommentsApi,
  updateWorkItemCommentApi,
} from '../../api/workItems';
import { useAuth } from '../../context/AuthContext';
import type { WorkItemCommentDto } from '../../types/api';
import { formatWorkItemDateTime, getUserInitials } from '../../utils/workItemBadges';

interface WorkItemCommentsTabProps {
  workItemId: number;
  canEditWorkItems: boolean;
  canDeleteWorkItems: boolean;
  onCommentCountChange: (nextCount: number) => void;
}

function isCommentEdited(comment: WorkItemCommentDto): boolean {
  const createdMs = Date.parse(comment.createdAt);
  const updatedMs = Date.parse(comment.updatedAt);
  if (Number.isNaN(createdMs) || Number.isNaN(updatedMs)) {
    return false;
  }
  return updatedMs - createdMs > 1000;
}

/**
 * Chronological discussion thread on a work item with author-only edit and author/lead delete.
 */
export function WorkItemCommentsTab({
  workItemId,
  canEditWorkItems,
  canDeleteWorkItems,
  onCommentCountChange,
}: WorkItemCommentsTabProps) {
  const { user: currentUser } = useAuth();

  const [comments, setComments] = useState<WorkItemCommentDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Add new comment state
  const [newBody, setNewBody] = useState('');
  const [isPosting, setIsPosting] = useState(false);

  // Inline edit state
  const [editingCommentId, setEditingCommentId] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // Inline delete confirm state
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setLoadError(null);
    setActionError(null);
    setEditingCommentId(null);
    setConfirmDeleteId(null);

    getWorkItemCommentsApi(workItemId, controller.signal)
      .then((list) => {
        if (!controller.signal.aborted) {
          setComments(list);
          onCommentCountChange(list.length);
        }
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setLoadError(err instanceof ApiError ? err.message : 'Unable to load comments.');
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => controller.abort();
  }, [workItemId, onCommentCountChange]);

  async function submitNewComment() {
    if (!canEditWorkItems || isPosting) return;
    const trimmed = newBody.trim();
    if (!trimmed) {
      setActionError('Comment text cannot be empty.');
      return;
    }

    setActionError(null);
    setIsPosting(true);
    try {
      const created = await createWorkItemCommentApi(workItemId, { body: trimmed });
      setComments((prev) => {
        const next = [...prev, created];
        onCommentCountChange(next.length);
        return next;
      });
      setNewBody('');
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Failed to post comment.');
    } finally {
      setIsPosting(false);
    }
  }

  function handlePostSubmit(e: FormEvent) {
    e.preventDefault();
    void submitNewComment();
  }

  function handleComposerKeyDown(e: ReactKeyboardEvent<HTMLTextAreaElement>) {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      void submitNewComment();
    }
  }

  function startEditing(comment: WorkItemCommentDto) {
    setActionError(null);
    setConfirmDeleteId(null);
    setEditingCommentId(comment.id);
    setEditDraft(comment.body);
  }

  async function saveEdit(commentId: number) {
    if (isSavingEdit) return;
    const trimmed = editDraft.trim();
    if (!trimmed) {
      setActionError('Comment text cannot be empty.');
      return;
    }

    setActionError(null);
    setIsSavingEdit(true);
    try {
      const updated = await updateWorkItemCommentApi(commentId, { body: trimmed });
      setComments((prev) => prev.map((c) => (c.id === commentId ? updated : c)));
      setEditingCommentId(null);
      setEditDraft('');
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Failed to update comment.');
    } finally {
      setIsSavingEdit(false);
    }
  }

  async function handleDeleteComment(commentId: number) {
    if (deletingId !== null) return;
    setActionError(null);
    setDeletingId(commentId);
    try {
      await deleteWorkItemCommentApi(commentId);
      setComments((prev) => {
        const next = prev.filter((c) => c.id !== commentId);
        onCommentCountChange(next.length);
        return next;
      });
      setConfirmDeleteId(null);
      if (editingCommentId === commentId) {
        setEditingCommentId(null);
      }
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Failed to delete comment.');
    } finally {
      setDeletingId(null);
    }
  }

  if (isLoading) {
    return (
      <div className="flex flex-1 items-center justify-center py-12 text-xs text-slate-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-indigo-600" />
        <span>Loading comments...</span>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="p-5">
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{loadError}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <div className="tcm-scroll flex-1 space-y-3 overflow-y-auto p-5">
        {actionError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{actionError}</span>
          </div>
        )}

        {comments.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-10 text-center">
            <MessageSquare className="mx-auto mb-2 h-5 w-5 text-slate-400" />
            <p className="text-xs font-medium text-slate-700">No comments yet</p>
            <p className="mt-1 text-[11px] text-slate-500">
              {canEditWorkItems
                ? 'Start the discussion by adding a comment below.'
                : 'No discussion comments have been posted on this work item.'}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {comments.map((comment) => {
              const isAuthor = currentUser?.id === comment.authorUserId;
              const canEditThis = canEditWorkItems && isAuthor;
              const canDeleteThis = canDeleteWorkItems || (canEditWorkItems && isAuthor);
              const isEditing = editingCommentId === comment.id;
              const isConfirmingDelete = confirmDeleteId === comment.id;
              const isDeletingThis = deletingId === comment.id;

              return (
                <article
                  key={comment.id}
                  className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-[10px] font-semibold text-indigo-700">
                        {getUserInitials(comment.authorName)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          <span className="font-semibold text-slate-900">
                            {comment.authorName}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            @{comment.authorUsername}
                          </span>
                          <span className="text-slate-300">•</span>
                          <span className="text-[11px] text-slate-500">
                            {formatWorkItemDateTime(comment.createdAt)}
                          </span>
                          {isCommentEdited(comment) && (
                            <span
                              className="rounded bg-slate-100 px-1.5 py-0.2 text-[10px] font-medium text-slate-500"
                              title={`Edited ${formatWorkItemDateTime(comment.updatedAt)}`}
                            >
                              edited
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {!isEditing && (canEditThis || canDeleteThis) && (
                      <div className="flex shrink-0 items-center gap-1">
                        {isConfirmingDelete ? (
                          <div className="flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2 py-0.5 text-[11px]">
                            <span className="font-medium text-red-700">Delete?</span>
                            <button
                              type="button"
                              disabled={isDeletingThis}
                              onClick={() => void handleDeleteComment(comment.id)}
                              className="font-semibold text-red-700 hover:underline disabled:opacity-50"
                            >
                              {isDeletingThis ? '...' : 'Yes'}
                            </button>
                            <span className="text-red-300">/</span>
                            <button
                              type="button"
                              disabled={isDeletingThis}
                              onClick={() => setConfirmDeleteId(null)}
                              className="text-slate-600 hover:underline disabled:opacity-50"
                            >
                              No
                            </button>
                          </div>
                        ) : (
                          <>
                            {canEditThis && (
                              <button
                                type="button"
                                onClick={() => startEditing(comment)}
                                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-indigo-600"
                                title="Edit comment"
                                aria-label="Edit comment"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {canDeleteThis && (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(comment.id)}
                                className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                title="Delete comment"
                                aria-label="Delete comment"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  {isEditing ? (
                    <div className="mt-2.5 space-y-2">
                      <textarea
                        rows={3}
                        maxLength={8000}
                        disabled={isSavingEdit}
                        value={editDraft}
                        onChange={(e) => setEditDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                            e.preventDefault();
                            void saveEdit(comment.id);
                          }
                        }}
                        className="w-full resize-y rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          disabled={isSavingEdit}
                          onClick={() => {
                            setEditingCommentId(null);
                            setEditDraft('');
                          }}
                          className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={isSavingEdit || !editDraft.trim()}
                          onClick={() => void saveEdit(comment.id)}
                          className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-3 py-1 text-[11px] font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                        >
                          {isSavingEdit && <Loader2 className="h-3 w-3 animate-spin" />}
                          <span>Save</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-2 pl-8 text-xs leading-relaxed break-words whitespace-pre-wrap text-slate-700">
                      {comment.body}
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>

      {canEditWorkItems && (
        <form
          onSubmit={handlePostSubmit}
          className="border-t border-slate-200 bg-slate-50/80 px-5 py-3.5"
        >
          <label htmlFor="work-item-new-comment" className="sr-only">
            Add a comment
          </label>
          <textarea
            id="work-item-new-comment"
            rows={3}
            maxLength={8000}
            disabled={isPosting}
            value={newBody}
            onChange={(e) => setNewBody(e.target.value)}
            onKeyDown={handleComposerKeyDown}
            placeholder="Write a comment... (Ctrl+Enter to post)"
            className="w-full resize-y rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:opacity-60"
          />
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="text-[11px] text-slate-400">
              Press Ctrl+Enter to submit
            </span>
            <button
              type="submit"
              disabled={isPosting || !newBody.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isPosting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              <span>{isPosting ? 'Posting...' : 'Post Comment'}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
