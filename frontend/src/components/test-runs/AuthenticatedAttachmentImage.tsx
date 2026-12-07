import { ImageOff, Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { fetchAttachmentBlobApi } from '../../api/testRuns';

interface AuthenticatedAttachmentImageProps {
  attachmentId: number;
  alt: string;
  className?: string;
}

export function AuthenticatedAttachmentImage({
  attachmentId,
  alt,
  className = '',
}: AuthenticatedAttachmentImageProps) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let createdUrl: string | null = null;

    setIsLoading(true);
    setHasError(false);
    setObjectUrl(null);

    fetchAttachmentBlobApi(attachmentId, controller.signal)
      .then((blob) => {
        if (controller.signal.aborted) return;
        createdUrl = URL.createObjectURL(blob);
        setObjectUrl(createdUrl);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setHasError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => {
      controller.abort();
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [attachmentId]);

  if (isLoading) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-slate-100 text-slate-400">
        <Loader2 className="h-4 w-4 animate-spin" />
      </div>
    );
  }

  if (hasError || !objectUrl) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-1 bg-slate-100 p-2 text-[10px] text-slate-500">
        <ImageOff className="h-4 w-4 text-slate-400" />
        <span>Preview unavailable</span>
      </div>
    );
  }

  return <img src={objectUrl} alt={alt} className={className} />;
}
