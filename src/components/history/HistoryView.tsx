import { useCallback, useEffect, useState } from 'react';
import { Download, Image as ImageIcon, Loader2, Send, Trash2 } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import type { GenerationJobRecord } from '../../shared/types.ts';

interface HistoryViewProps {
  onBackToStudio: () => void;
  canSendTelegram: boolean;
}

export function HistoryView({ onBackToStudio, canSendTelegram }: HistoryViewProps) {
  const [jobs, setJobs] = useState<GenerationJobRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ jobs: GenerationJobRecord[] }>('/api/generations');
      setJobs(res.jobs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load generation history.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const handleDelete = async (id: number) => {
    setBusyId(id);
    setNotice(null);
    try {
      await apiFetch(`/api/generations/${id}`, { method: 'DELETE' });
      setJobs((prev) => prev.filter((j) => j.id !== id));
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Failed to delete item.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSendTelegram = async (id: number) => {
    setBusyId(id);
    setNotice(null);
    try {
      await apiFetch(`/api/generations/${id}/send-telegram`, { method: 'POST' });
      setNotice('Photograph sent to your private Telegram chat.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Telegram delivery failed.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#DED6C1]">
        <div>
          <h1 className="text-2xl font-bold text-[#123B32] tracking-tight">
            Generated Photographs
          </h1>
          <p className="text-sm text-[#5A615D] mt-1">
            Your recent compositions are stored privately for your account or session and can be deleted anytime.
          </p>
        </div>
        <button
          type="button"
          onClick={onBackToStudio}
          className="px-4 py-2.5 rounded-xl bg-[#123B32] hover:bg-[#0D2B24] text-[#F7F3E8] text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
        >
          New Composition
        </button>
      </div>

      {notice && (
        <div
          role="status"
          className="mt-4 p-3 rounded-xl bg-white border border-[#DED6C1] text-sm text-[#123B32]"
        >
          {notice}
        </div>
      )}

      {error && (
        <div role="alert" className="mt-4 p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 mt-6">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-72 rounded-2xl bg-[#EAE3D0] animate-pulse" />
          ))}
        </div>
      ) : jobs.length === 0 ? (
        <div className="mt-10 bg-white rounded-2xl border border-[#DED6C1] p-10 text-center max-w-lg mx-auto">
          <div className="w-12 h-12 rounded-xl bg-[#F7F3E8] text-[#123B32] flex items-center justify-center mx-auto mb-4">
            <ImageIcon className="w-6 h-6" />
          </div>
          <h2 className="text-base font-bold text-[#123B32]">No compositions generated yet</h2>
          <p className="text-sm text-[#5A615D] mt-1.5">
            Upload a photograph or select a sample portrait in the Studio, customize your design, and click Generate.
          </p>
          <button
            type="button"
            onClick={onBackToStudio}
            className="mt-5 px-5 py-2.5 rounded-xl bg-[#123B32] text-[#F7F3E8] text-sm font-semibold hover:bg-[#0D2B24] transition-colors"
          >
            Open Studio
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 mt-6">
          {jobs.map((job) => (
            <article
              key={job.id}
              className="bg-white rounded-2xl border border-[#E2DAC5] overflow-hidden flex flex-col"
            >
              <div className="aspect-[4/3] bg-[#102620] flex items-center justify-center overflow-hidden p-2">
                {job.previewUrl ? (
                  <img
                    src={job.previewUrl}
                    alt={`Generated ${job.category.toLowerCase()} composition #${job.id}`}
                    referrerPolicy="no-referrer"
                    className="max-w-full max-h-full object-contain rounded"
                  />
                ) : (
                  <span className="text-xs text-[#95A49E]">
                    {job.status === 'FAILED' ? 'Generation failed' : job.status}
                  </span>
                )}
              </div>

              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-[#123B32]">
                    {job.templateName || 'Custom Composition'}
                  </div>
                  <div className="mt-1 text-xs text-[#5A615D] flex items-center flex-wrap gap-1.5 font-mono tabular-nums">
                    <span>{job.category === 'SINGLE' ? 'Single' : 'Group'}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {job.originalWidth}×{job.originalHeight}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{job.outputFormat.toUpperCase()}</span>
                  </div>
                  <div className="mt-1 text-[11px] text-[#7A807C]">
                    {new Date(job.createdAt).toLocaleString()}
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-[#EFE9D8]">
                  {job.downloadUrl && (
                    <a
                      href={job.downloadUrl}
                      download={`selam-frame-${job.id}.${job.outputFormat === 'jpeg' ? 'jpg' : 'png'}`}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#123B32] hover:bg-[#0D2B24] text-[#F7F3E8] text-xs font-semibold transition-colors"
                    >
                      <Download className="w-3.5 h-3.5 text-[#D6AE55]" />
                      <span>Download</span>
                    </a>
                  )}
                  {canSendTelegram && job.status === 'COMPLETED' && (
                    <button
                      type="button"
                      disabled={busyId === job.id}
                      onClick={() => handleSendTelegram(job.id)}
                      aria-label={`Send composition ${job.id} to Telegram`}
                      className="min-w-[38px] min-h-[36px] inline-flex items-center justify-center rounded-lg border border-[#D8D0BA] hover:bg-[#F7F3E8] text-[#123B32]"
                    >
                      {busyId === job.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busyId === job.id}
                    onClick={() => handleDelete(job.id)}
                    aria-label={`Delete composition ${job.id}`}
                    className="min-w-[38px] min-h-[36px] inline-flex items-center justify-center rounded-lg border border-red-200 hover:bg-red-50 text-red-700"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
