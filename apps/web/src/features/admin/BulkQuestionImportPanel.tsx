import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Link2,
  Upload,
  X,
} from 'lucide-react';
import {
  QUESTION_IMPORT_CSV_TEMPLATE,
  QUESTION_IMPORT_JSON_TEMPLATE,
  QUESTION_TYPE_LABELS,
  STAGES,
  STAGE_CONFIG,
  parseImportedQuestions,
  type QuestionImportFormat,
  type Stage,
} from '@cdc/shared';
import { apiFetch } from '../../lib/api';
import { Badge, Button, Panel } from '../../components/ui/Primitives';

interface BulkQuestionImportPanelProps {
  disabled?: boolean;
  onImported: () => Promise<void>;
  onNotify: (tone: 'info' | 'success' | 'danger' | 'warning', text: string) => void;
}

interface RawImportSource {
  content: string;
  format?: QuestionImportFormat;
  label: string;
}

const MAX_LOCAL_BYTES = 2 * 1024 * 1024;
const BULK_CHUNK_SIZE = 200;

function downloadTemplate(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function BulkQuestionImportPanel({
  disabled = false,
  onImported,
  onNotify,
}: BulkQuestionImportPanelProps) {
  const [driveUrl, setDriveUrl] = useState('');
  const [defaultStage, setDefaultStage] = useState<Stage | ''>('');
  const [defaultIsPublished, setDefaultIsPublished] = useState(true);
  const [rawSource, setRawSource] = useState<RawImportSource | null>(null);
  const [loadingUrl, setLoadingUrl] = useState(false);
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const preview = useMemo(() => {
    if (!rawSource) return null;
    return parseImportedQuestions(rawSource.content, {
      format: rawSource.format,
      defaultStage: defaultStage || undefined,
      defaultIsPublished,
    });
  }, [rawSource, defaultStage, defaultIsPublished]);

  const busy = disabled || loadingUrl || importing;

  const clearPreview = () => {
    setRawSource(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleLocalFile = async (file: File | null) => {
    if (!file) return;
    if (file.size === 0) {
      onNotify('warning', 'Selected file is empty.');
      return;
    }
    if (file.size > MAX_LOCAL_BYTES) {
      onNotify('warning', 'File is larger than 2 MB. Split it into smaller CSV/JSON files.');
      return;
    }

    try {
      const content = await file.text();
      const lower = file.name.toLowerCase();
      const format: QuestionImportFormat | undefined = lower.endsWith('.json')
        ? 'json'
        : lower.endsWith('.csv')
          ? 'csv'
          : undefined;
      setRawSource({ content, format, label: file.name });
    } catch {
      onNotify('danger', 'Could not read the selected file.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleLoadFromUrl = async () => {
    const trimmed = driveUrl.trim();
    if (!trimmed) {
      onNotify('warning', 'Paste a public Google Drive, Google Sheet, or CSV/JSON link first.');
      return;
    }

    setLoadingUrl(true);
    try {
      const res = await apiFetch<{
        content: string;
        format: QuestionImportFormat;
        sourceKind: 'google-sheet' | 'google-drive' | 'direct';
      }>('/admin/questions/import-fetch', {
        method: 'POST',
        body: JSON.stringify({ url: trimmed }),
      });

      const label =
        res.sourceKind === 'google-sheet'
          ? 'Google Sheet (CSV)'
          : res.sourceKind === 'google-drive'
            ? `Google Drive (${res.format.toUpperCase()})`
            : `Remote URL (${res.format.toUpperCase()})`;
      setRawSource({ content: res.content, format: res.format, label });
      onNotify('success', `Loaded ${label} — review the preview below before importing.`);
    } catch (err) {
      onNotify('danger', (err as Error).message);
    } finally {
      setLoadingUrl(false);
    }
  };

  const handleConfirmImport = async () => {
    if (!preview || preview.valid.length === 0) return;

    setImporting(true);
    let totalInserted = 0;
    try {
      for (let i = 0; i < preview.valid.length; i += BULK_CHUNK_SIZE) {
        const chunk = preview.valid.slice(i, i + BULK_CHUNK_SIZE);
        const res = await apiFetch<{ insertedCount: number }>('/admin/questions/bulk', {
          method: 'POST',
          body: JSON.stringify({ questions: chunk }),
        });
        totalInserted += res.insertedCount;
      }

      const skippedSuffix =
        preview.invalid.length > 0 ? ` (${preview.invalid.length} invalid row(s) skipped)` : '';
      onNotify('success', `Imported ${totalInserted} question(s)${skippedSuffix}.`);
      clearPreview();
      setDriveUrl('');
      await onImported();
    } catch (err) {
      const prefix =
        totalInserted > 0 ? `Imported ${totalInserted} before error: ` : '';
      onNotify('danger', `${prefix}${(err as Error).message}`);
      if (totalInserted > 0) await onImported();
    } finally {
      setImporting(false);
    }
  };

  return (
    <Panel
      title="Load Questions from Drive / File"
      subtitle="Upload a local CSV or JSON file, or paste a public Google Drive / Google Sheet link (Anyone with the link)"
      action={
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() =>
              downloadTemplate(
                QUESTION_IMPORT_CSV_TEMPLATE,
                'iq-arena-questions-template.csv',
                'text/csv;charset=utf-8',
              )
            }
          >
            <Download className="h-3.5 w-3.5" /> CSV Template
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() =>
              downloadTemplate(
                QUESTION_IMPORT_JSON_TEMPLATE,
                'iq-arena-questions-template.json',
                'application/json;charset=utf-8',
              )
            }
          >
            <Download className="h-3.5 w-3.5" /> JSON Template
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-3 md:grid-cols-2">
          {/* Local Computer Drive */}
          <div className="flex flex-col justify-between gap-3 rounded-2xl border border-white/80 bg-white/45 p-4 backdrop-blur-sm">
            <div>
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.12em] text-slate-800">
                <FileSpreadsheet className="h-4 w-4 text-arena-primary" />
                From Computer (Local Drive)
              </p>
              <p className="mt-1 text-[11px] font-medium text-slate-600">
                Choose a <span className="font-mono font-bold">.csv</span> or{' '}
                <span className="font-mono font-bold">.json</span> file (up to 2 MB).
              </p>
            </div>
            <div>
              <label
                className={`inline-flex items-center gap-2 rounded-xl border border-arena-primary bg-arena-primary px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-blue-800 ${
                  busy ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
                }`}
              >
                <Upload className="h-3.5 w-3.5" />
                Choose CSV / JSON File
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.json,text/csv,application/json"
                  disabled={busy}
                  onChange={(e) => handleLocalFile(e.target.files?.[0] ?? null)}
                  className="sr-only"
                />
              </label>
            </div>
          </div>

          {/* Public Google Drive / Google Sheet URL */}
          <div className="flex flex-col justify-between gap-3 rounded-2xl border border-white/80 bg-white/45 p-4 backdrop-blur-sm">
            <div>
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.12em] text-slate-800">
                <Link2 className="h-4 w-4 text-emerald-700" />
                From Google Drive / Sheet Link
              </p>
              <p className="mt-1 text-[11px] font-medium text-slate-600">
                Paste a public share link (&ldquo;Anyone with the link&rdquo; Viewer).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="url"
                value={driveUrl}
                disabled={busy}
                onChange={(e) => setDriveUrl(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleLoadFromUrl();
                  }
                }}
                placeholder="https://docs.google.com/spreadsheets/d/..."
                className="liquid-glass-input min-w-[200px] flex-1 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 outline-none"
              />
              <Button
                type="button"
                variant="success"
                size="sm"
                disabled={busy || !driveUrl.trim()}
                onClick={() => void handleLoadFromUrl()}
              >
                {loadingUrl ? 'Loading...' : 'Load Link'}
              </Button>
            </div>
          </div>
        </div>

        {/* Fallback defaults applied only when a row omits stage / published status */}
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-white/70 bg-white/40 px-3.5 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <label
              htmlFor="import-default-stage"
              className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-700"
            >
              Default Stage (optional)
            </label>
            <select
              id="import-default-stage"
              value={defaultStage}
              disabled={busy}
              onChange={(e) => setDefaultStage(e.target.value as Stage | '')}
              className="liquid-glass-pill rounded-full px-3 py-1 text-xs font-bold text-slate-900 outline-none"
            >
              <option value="">Use stage column in file</option>
              {STAGES.map((s) => (
                <option key={s} value={s}>
                  S{STAGE_CONFIG[s].order} — {STAGE_CONFIG[s].label}
                </option>
              ))}
            </select>
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-slate-800">
            <input
              type="checkbox"
              checked={defaultIsPublished}
              disabled={busy}
              onChange={(e) => setDefaultIsPublished(e.target.checked)}
              className="h-4 w-4 accent-emerald-600"
            />
            <span>Publish imported questions by default</span>
          </label>
        </div>

        {/* Preview & Errors */}
        {preview && rawSource && (
          <div className="space-y-3 rounded-2xl border border-white/80 bg-white/60 p-4 backdrop-blur-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="neutral">{rawSource.label}</Badge>
                <Badge tone="primary">{preview.format.toUpperCase()}</Badge>
                <Badge tone="success">
                  <CheckCircle2 className="h-3 w-3" /> {preview.valid.length} ready
                </Badge>
                {preview.invalid.length > 0 && (
                  <Badge tone="danger">
                    <AlertTriangle className="h-3 w-3" /> {preview.invalid.length} error(s)
                  </Badge>
                )}
              </div>
              <button
                type="button"
                onClick={clearPreview}
                disabled={importing}
                className="inline-flex items-center gap-1 rounded-full border border-white/80 bg-white/80 px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-white disabled:opacity-50"
              >
                <X className="h-3.5 w-3.5" /> Clear
              </button>
            </div>

            {preview.invalid.length > 0 && (
              <div className="max-h-36 space-y-1 overflow-y-auto rounded-xl border border-rose-200/90 bg-rose-50/80 p-3 text-xs text-rose-900">
                <p className="font-bold">Skipped rows with validation errors:</p>
                {preview.invalid.map((err, idx) => (
                  <p key={`${err.rowNumber}-${idx}`} className="font-medium">
                    <span className="font-mono font-bold">Row {err.rowNumber}:</span> {err.message}
                    {err.previewText ? ` ("${err.previewText.slice(0, 50)}")` : ''}
                  </p>
                ))}
              </div>
            )}

            {preview.valid.length > 0 && (
              <div className="max-h-60 overflow-auto rounded-xl border border-white/80 bg-white/75">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-slate-900 text-[10px] uppercase tracking-wider text-white">
                    <tr>
                      <th className="px-3 py-2">#</th>
                      <th className="px-3 py-2">Stage</th>
                      <th className="px-3 py-2">Type</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2">Prompt</th>
                      <th className="px-3 py-2">Answer</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/80">
                    {preview.valid.slice(0, 100).map((q, idx) => (
                      <tr key={idx} className="hover:bg-blue-50/50">
                        <td className="px-3 py-2 font-mono font-bold text-slate-600">{idx + 1}</td>
                        <td className="whitespace-nowrap px-3 py-2 font-bold text-slate-800">
                          {STAGE_CONFIG[q.stage].label}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 font-semibold text-blue-800">
                          {QUESTION_TYPE_LABELS[q.type]}
                          {q.type === 'FILL_IN_BLANK' && q.mediaMode ? ` (${q.mediaMode})` : ''}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 font-bold">
                          {q.isPublished === false ? (
                            <span className="text-amber-800">Draft</span>
                          ) : (
                            <span className="text-emerald-700">Published</span>
                          )}
                        </td>
                        <td className="max-w-[260px] truncate px-3 py-2 font-medium text-slate-900">
                          {q.text}
                        </td>
                        <td className="max-w-[160px] truncate px-3 py-2 font-mono font-bold text-emerald-800">
                          {q.correctAnswer}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {preview.valid.length > 100 && (
                  <p className="border-t border-slate-200/80 bg-slate-50/90 px-3 py-1.5 text-center text-[11px] font-semibold text-slate-600">
                    Showing first 100 of {preview.valid.length} valid questions. All{' '}
                    {preview.valid.length} will be imported.
                  </p>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={importing}
                onClick={clearPreview}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                size="md"
                disabled={busy || preview.valid.length === 0}
                onClick={() => void handleConfirmImport()}
              >
                <CheckCircle2 className="h-4 w-4" />
                {importing
                  ? 'Importing...'
                  : `Import ${preview.valid.length} Question${preview.valid.length === 1 ? '' : 's'}`}
              </Button>
            </div>
          </div>
        )}
      </div>
    </Panel>
  );
}
