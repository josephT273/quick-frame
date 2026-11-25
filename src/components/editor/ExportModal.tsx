import { useState } from 'react';
import { CheckCircle2, Download, Loader2, Send, X, AlertCircle } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import type { GenerationJobRecord } from '../../shared/types.ts';

interface ExportModalProps {
  job: GenerationJobRecord & {
    exifCorrected?: boolean;
    fileSize?: number;
    telegramSent?: boolean;
    telegramError?: string | null;
  };
  onClose: () => void;
  canSendTelegram: boolean;
}

export function ExportModal({ job, onClose, canSendTelegram }: ExportModalProps) {
  const [sending, setSending] = useState(false);
  const [telegramStatus, setTelegramStatus] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(() => {
    if (job.telegramSent) {
      return {
        type: 'success',
        message: 'Sent to your private Telegram chat as a lossless file.',
      };
    }
    if (job.telegramError) {
      return {
        type: 'error',
        message: job.telegramError,
      };
    }
    return null;
  });

  const handleSendTelegram = async () => {
    setSending(true);
    setTelegramStatus(null);
    try {
      const res = await apiFetch<{ sent: boolean; method?: string; error?: string }>(
        `/api/generations/${job.id}/send-telegram`,
        { method: 'POST' }
      );
      if (res.sent) {
        setTelegramStatus({
          type: 'success',
          message: 'Sent to your private Telegram chat.',
        });
      }
    } catch (err) {
      setTelegramStatus({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to send via Telegram right now. Your image is still ready to download.',
      });
    } finally {
      setSending(false);
    }
  };

  const formattedSize = job.fileSize
    ? job.fileSize > 1024 * 1024
      ? `${(job.fileSize / (1024 * 1024)).toFixed(2)} MB`
      : `${Math.round(job.fileSize / 1024)} KB`
    : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-[#F7F3E8] text-[#242424] rounded-2xl border border-[#DED6C1] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        <div className="flex items-center justify-between px-5 py-3.5 bg-white border-b border-[#E5DEC9]">
          <div>
            <h2 id="export-modal-title" className="text-base font-bold text-[#123B32]">
              Generated Photograph Ready
            </h2>
            <p className="text-xs text-[#5A615D] font-mono tabular-nums mt-0.5">
              {job.originalWidth} × {job.originalHeight}px · {job.outputFormat.toUpperCase()}
              {formattedSize ? ` · ${formattedSize}` : ''}
              {job.exifCorrected ? ' · EXIF Oriented' : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close generated preview"
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-lg hover:bg-[#EFE9D8] text-[#242424]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-auto p-4 sm:p-6 bg-[#102620] flex items-center justify-center">
          {job.previewUrl ? (
            <img
              src={job.previewUrl}
              alt="Final generated Ethiopian Christian photograph"
              referrerPolicy="no-referrer"
              className="max-h-[55vh] max-w-full object-contain rounded-lg shadow-xl ring-1 ring-white/15"
            />
          ) : (
            <p className="text-sm text-[#E7E0CE]">Preview unavailable.</p>
          )}
        </div>

        <div className="px-5 py-4 bg-white border-t border-[#E5DEC9] space-y-3">
          {telegramStatus && (
            <div
              role="status"
              className={`flex items-start gap-2 text-xs p-3 rounded-lg border ${
                telegramStatus.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              {telegramStatus.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
              )}
              <span>{telegramStatus.message}</span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 flex-1">
              {job.downloadUrl && (
                <a
                  href={job.downloadUrl}
                  download={`selam-frame-${job.id}.${job.outputFormat === 'jpeg' ? 'jpg' : 'png'}`}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#123B32] hover:bg-[#0D2B24] text-[#F7F3E8] text-sm font-semibold transition-colors"
                >
                  <Download className="w-4 h-4 text-[#D6AE55]" />
                  <span>Download Full Resolution</span>
                </a>
              )}

              {canSendTelegram && (
                <button
                  type="button"
                  onClick={handleSendTelegram}
                  disabled={sending}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[#123B32] text-[#123B32] hover:bg-[#F7F3E8] text-sm font-semibold transition-colors disabled:opacity-60"
                >
                  {sending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  <span>Send to Telegram</span>
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-sm font-medium text-[#5A615D] hover:bg-[#EFE9D8] transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
