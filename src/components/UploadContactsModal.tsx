import { FileText, Upload, X } from 'lucide-react';
import { useState, type ChangeEvent, type FormEvent } from 'react';
import { apiRequest } from '../lib/api';
import type { Lang } from '../lib/i18n';
import type { SystemState } from '../lib/types';

interface UploadContactsModalProps {
  open: boolean;
  lang: Lang;
  onClose: () => void;
  onImported: (state: SystemState) => void;
}

const SAMPLE_CSV = `Name,Phone,SMSCount,CallCount,DaysAgo
Mama,+255712000001,34,18,1
Baba,+255712000003,20,14,3
Juma,+255712000002,2,1,16
Rafiki Zamani,+255712000004,1,0,32
Mteja Zamani,+255712000005,0,1,45`;

export function UploadContactsModal({
  open,
  lang,
  onClose,
  onImported,
}: UploadContactsModalProps) {
  const [rawText, setRawText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setRawText(text);
    setError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ state: SystemState }>('/api/import', {
        method: 'POST',
        body: JSON.stringify({ rawText }),
      });
      onImported(res.state);
      setRawText('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-indigo-600" />
            <h2 className="text-base font-bold text-slate-900">
              {lang === 'sw' ? 'Pakia Majina (CSV / vCard)' : 'Upload Contacts & SMS (CSV / .vcf)'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <p className="text-xs text-slate-600">
            {lang === 'sw'
              ? 'Pakia faili ya .csv (Name, Phone, SMSCount, CallCount, DaysAgo) au .vcf (vCard).'
              : 'Upload a .csv (Name, Phone, SMSCount, CallCount, DaysAgo) or .vcf file, or paste records below.'}
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100">
              <Upload className="h-4 w-4" />
              <span>{lang === 'sw' ? 'Chagua Faili' : 'Choose .csv / .vcf File'}</span>
              <input
                type="file"
                accept=".csv,.vcf,.txt"
                onChange={handleFile}
                className="sr-only"
              />
            </label>

            <button
              type="button"
              onClick={() => setRawText(SAMPLE_CSV)}
              className="rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
            >
              {lang === 'sw' ? 'Tumia Mfano (test.csv)' : 'Load Sample (test.csv)'}
            </button>
          </div>

          <textarea
            rows={7}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder="Name,Phone,SMSCount,CallCount,DaysAgo&#10;Mama,+255712000001,34,18,1"
            className="w-full rounded-xl border border-slate-200 p-3 font-mono text-xs outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          />

          {error ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          ) : null}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              {lang === 'sw' ? 'Ghairi' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={loading || !rawText.trim()}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {loading
                ? '...'
                : lang === 'sw'
                  ? 'Pakia & Changanua'
                  : 'Import & Analyze'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
