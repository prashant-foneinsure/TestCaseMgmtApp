import { Download, Loader2, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { fetchAttachmentBlobApi } from '../../api/testRuns';
import { formatBytes, formatRunDateTime } from '../../utils/testRunBadges';
import { AuthenticatedAttachmentImage } from './AuthenticatedAttachmentImage';

/**
 * Minimal attachment shape accepted by the lightbox (satisfied by TestRunAttachmentDto and
 * WorkItemLinkedAttachmentDto).
 */
export interface LightboxAttachment {
  id: number;
  originalFileName: string;
  sizeBytes: number;
  uploadedByName?: string | null;
  uploadedAt?: string | null;
}

interface ScreenshotLightboxModalProps {
  attachment: LightboxAttachment;
  canDelete: boolean;
  isDeleting: boolean;
  onClose: () => void;
  onDelete: (attachmentId: number) => void;
}

export function ScreenshotLightboxModal({
  attachment,
  canDelete,
  isDeleting,
  onClose,
  onDelete,
}: ScreenshotLightboxModalProps) {
  const [isDownloading, setIsDownloading] = useState(false);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  async function handleDownload() {
    setIsDownloading(true);
    try {
      const blob = await fetchAttachmentBlobApi(attachment.id);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = attachment.originalFileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } finally {
      setIsDownloading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-slate-950/85 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`Screenshot preview: ${attachment.originalFileName}`}
      onClick={onClose}
    >
      {/* Top Bar */}
      <div
        className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 rounded-t-xl border border-slate-800 bg-slate-900 px-4 py-3 text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-w-0">
          <div className="truncate text-xs font-semibold text-white">
            {attachment.originalFileName}
          </div>
          <div className="text-[11px] text-slate-400">
            {formatBytes(attachment.sizeBytes)}
            {attachment.uploadedByName && <> • Uploaded by {attachment.uploadedByName}</>}
            {attachment.uploadedAt && <> on {formatRunDateTime(attachment.uploadedAt)}</>}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            disabled={isDownloading}
            onClick={() => void handleDownload()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-100 hover:bg-slate-700 disabled:opacity-60"
          >
            {isDownloading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            <span>Download</span>
          </button>

          {canDelete && (
            <button
              type="button"
              disabled={isDeleting}
              onClick={() => onDelete(attachment.id)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/15 px-3 py-1.5 text-xs font-medium text-red-200 hover:bg-red-500/25 disabled:opacity-60"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{isDeleting ? 'Deleting...' : 'Delete'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
            aria-label="Close preview"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Image Container */}
      <div
        className="mx-auto flex flex-1 w-full max-w-6xl items-center justify-center overflow-auto rounded-b-xl border-x border-b border-slate-800 bg-slate-900/70 p-4"
        onClick={(e) => e.stopPropagation()}
      >
        <AuthenticatedAttachmentImage
          attachmentId={attachment.id}
          alt={attachment.originalFileName}
          className="max-h-[78vh] max-w-full rounded-lg object-contain shadow-2xl"
        />
      </div>
    </div>
  );
}
