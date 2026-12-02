import { Download, Search } from 'lucide-react';
import { useState } from 'react';
import type { Lang } from '../lib/i18n';
import type { ContactRecord } from '../lib/types';

interface PhonebookViewProps {
  contacts: ContactRecord[];
  lang: Lang;
}

export function PhonebookView({ contacts, lang }: PhonebookViewProps) {
  const [query, setQuery] = useState('');
  const filtered = contacts.filter((c) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return c.savedName.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="relative min-w-[240px] flex-1">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={lang === 'sw' ? 'Tafuta jina au namba...' : 'Search name or phone...'}
            className="w-full rounded-xl border border-slate-200 py-2 pr-3 pl-9 text-sm outline-none focus:border-indigo-500"
          />
        </div>
        {contacts.length > 0 ? (
          <a
            href="/api/export/active.vcf"
            download="active-contacts.vcf"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-4 w-4" />
            <span>{lang === 'sw' ? 'Pakua .vcf' : 'Export .vcf'}</span>
          </a>
        ) : null}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((c) => (
          <div key={c.id} className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-semibold text-slate-900">{c.savedName}</div>
                <div className="mt-0.5 font-mono text-xs text-slate-600">{c.phone}</div>
              </div>
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                {c.category}
              </span>
            </div>
            <div className="mt-3 text-xs text-slate-500">
              {lang === 'sw' ? 'Simu:' : 'Calls:'} {c.callCount}
            </div>
          </div>
        ))}
        {filtered.length === 0 ? (
          <div className="col-span-full rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
            {lang === 'sw' ? 'Hakuna majina yanayolingana.' : 'No matching active contacts.'}
          </div>
        ) : null}
      </div>
    </div>
  );
}
