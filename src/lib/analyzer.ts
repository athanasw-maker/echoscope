import type {
  AnalysisSummary,
  CacheEntry,
  ContactAnalysisItem,
  ContactRecord,
  RecoveryRequest,
  SmsMessage,
  TimeframeDays,
  UserProfile,
} from './types';

const DAY_MS = 86_400_000;

export function normalizePhoneKey(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length >= 9) {
    return digits.slice(-9);
  }
  return digits || phone.trim().toLowerCase();
}

export function analyzeContacts(
  contacts: ContactRecord[],
  smsLogs: SmsMessage[],
  timeframeDays: TimeframeDays,
  now = Date.now(),
): AnalysisSummary {
  const smsByContact = new Map<string, { count: number; lastTs: number | null }>();
  for (const msg of smsLogs) {
    const existing = smsByContact.get(msg.contactId);
    if (!existing) {
      smsByContact.set(msg.contactId, { count: 1, lastTs: msg.timestamp });
    } else {
      existing.count += 1;
      if (existing.lastTs === null || msg.timestamp > existing.lastTs) {
        existing.lastTs = msg.timestamp;
      }
    }
  }

  let totalInteractionsAll = 0;
  const rawItems = contacts.map((contact) => {
    const smsMeta = smsByContact.get(contact.id);
    const smsCount = smsMeta?.count ?? 0;
    const callCount = Math.max(0, Number(contact.callCount) || 0);
    const totalInteractions = callCount + smsCount;
    totalInteractionsAll += totalInteractions;

    let lastInteractionAt: number | null = contact.lastCallAt ?? null;
    if (smsMeta?.lastTs !== null && smsMeta?.lastTs !== undefined) {
      lastInteractionAt =
        lastInteractionAt === null ? smsMeta.lastTs : Math.max(lastInteractionAt, smsMeta.lastTs);
    }

    const referenceTs = lastInteractionAt ?? contact.addedAt ?? now;
    const daysSinceLastInteraction = Math.max(0, Math.floor((now - referenceTs) / DAY_MS));
    const isInactive = daysSinceLastInteraction >= timeframeDays;

    return {
      contactId: contact.id,
      savedName: contact.savedName,
      phone: contact.phone,
      category: contact.category,
      callCount,
      smsCount,
      totalInteractions,
      lastInteractionAt,
      daysSinceLastInteraction,
      isInactive,
    };
  });

  const items: ContactAnalysisItem[] = rawItems
    .map((item) => ({
      ...item,
      interactionPct:
        totalInteractionsAll > 0
          ? Math.round((item.totalInteractions / totalInteractionsAll) * 1000) / 10
          : 0,
    }))
    .sort((a, b) => {
      if (b.interactionPct !== a.interactionPct) {
        return b.interactionPct - a.interactionPct;
      }
      return a.daysSinceLastInteraction - b.daysSinceLastInteraction;
    });

  const inactiveCount = items.filter((i) => i.isInactive).length;

  return {
    timeframeDays,
    generatedAt: now,
    totalContacts: items.length,
    activeCount: items.length - inactiveCount,
    inactiveCount,
    totalInteractions: totalInteractionsAll,
    items,
  };
}

export function pruneInactiveContacts(
  contacts: ContactRecord[],
  smsLogs: SmsMessage[],
  timeframeDays: TimeframeDays,
  profile: UserProfile,
  now = Date.now(),
): { remainingContacts: ContactRecord[]; prunedEntries: CacheEntry[] } {
  const analysis = analyzeContacts(contacts, smsLogs, timeframeDays, now);
  const analysisById = new Map(analysis.items.map((item) => [item.contactId, item]));

  const remainingContacts: ContactRecord[] = [];
  const prunedEntries: CacheEntry[] = [];

  for (const contact of contacts) {
    const item = analysisById.get(contact.id);
    if (item && item.isInactive) {
      prunedEntries.push({
        id: `cache-${contact.id}-${now}`,
        ownerUserId: profile.userId,
        savedName: contact.savedName,
        phone: contact.phone,
        category: contact.category,
        deletedAt: now,
        daysInactiveAtDeletion: item.daysSinceLastInteraction,
        interactionPctAtDeletion: item.interactionPct,
        totalInteractionsAtDeletion: item.totalInteractions,
        ownerUserName: profile.userName,
        deviceType: profile.deviceType,
        deviceModel: profile.deviceModel,
        timeframeUsedDays: timeframeDays,
      });
    } else {
      remainingContacts.push(contact);
    }
  }

  return { remainingContacts, prunedEntries };
}

function parseCsvRow(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

export function parseImportedContacts(
  rawText: string,
  ownerUserId: string,
  now = Date.now(),
): { contacts: ContactRecord[]; smsLogs: SmsMessage[] } {
  const text = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!text) return { contacts: [], smsLogs: [] };

  const contacts: ContactRecord[] = [];
  const smsLogs: SmsMessage[] = [];

  if (/BEGIN:VCARD/i.test(text)) {
    const unfolded = text.replace(/\n[ \t]/g, '');
    const blocks = unfolded.split(/END:VCARD/i);
    let idx = 0;
    for (const block of blocks) {
      if (!/BEGIN:VCARD/i.test(block)) continue;
      const lines = block.split('\n').map((l) => l.trim());
      let fn = '';
      let nName = '';
      let phone = '';
      let category = 'Imported vCard';
      let smsCount = 0;
      let callCount = 0;
      let daysAgo = 0;

      for (const line of lines) {
        const colonIdx = line.indexOf(':');
        if (colonIdx === -1) continue;
        const prop = line.slice(0, colonIdx).toUpperCase();
        const val = line.slice(colonIdx + 1).trim();
        if (prop === 'FN' || prop.startsWith('FN;')) {
          fn = val;
        } else if (prop === 'N' || prop.startsWith('N;')) {
          const parts = val.split(';').filter(Boolean);
          if (parts.length) nName = parts.slice(0, 2).reverse().join(' ').trim();
        } else if ((prop === 'TEL' || prop.startsWith('TEL;')) && !phone) {
          phone = val;
        } else if (prop === 'CATEGORIES' || prop.startsWith('CATEGORIES;')) {
          if (val) category = val.split(',')[0].trim();
        } else if (prop === 'X-SMS-COUNT') {
          smsCount = Math.max(0, Number.parseInt(val, 10) || 0);
        } else if (prop === 'X-CALL-COUNT') {
          callCount = Math.max(0, Number.parseInt(val, 10) || 0);
        } else if (prop === 'X-DAYS-AGO') {
          daysAgo = Math.max(0, Number.parseInt(val, 10) || 0);
        }
      }

      const savedName = (fn || nName || phone).trim();
      if (!savedName || !phone) continue;

      idx += 1;
      const contactId = `c-vcf-${now}-${idx}`;
      const ts = now - daysAgo * DAY_MS;
      contacts.push({
        id: contactId,
        ownerUserId,
        savedName,
        phone,
        category,
        callCount,
        lastCallAt: callCount > 0 ? ts : null,
        addedAt: ts,
      });

      const cappedSms = Math.min(smsCount, 500);
      for (let s = 0; s < cappedSms; s += 1) {
        smsLogs.push({
          id: `s-vcf-${now}-${idx}-${s}`,
          ownerUserId,
          contactId,
          direction: s % 2 === 0 ? 'inbound' : 'outbound',
          snippet: 'Imported SMS record',
          timestamp: ts,
        });
      }
    }
    return { contacts, smsLogs };
  }

  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  let rowIdx = 0;
  for (let i = 0; i < lines.length; i += 1) {
    const cols = parseCsvRow(lines[i]);
    if (cols.length < 2) continue;
    if (i === 0 && /^(name|savedname|contact)$/i.test(cols[0])) {
      continue;
    }

    const savedName = cols[0].trim();
    const phone = cols[1].trim();
    if (!savedName || !phone) continue;

    const smsCount = Math.max(0, Number.parseInt(cols[2] ?? '0', 10) || 0);
    const callCount = Math.max(0, Number.parseInt(cols[3] ?? '0', 10) || 0);
    const daysAgo = Math.max(0, Number.parseInt(cols[4] ?? '0', 10) || 0);
    const category = (cols[5] ?? 'Imported CSV').trim() || 'Imported CSV';

    rowIdx += 1;
    const contactId = `c-csv-${now}-${rowIdx}`;
    const interactionTs = now - daysAgo * DAY_MS;

    contacts.push({
      id: contactId,
      ownerUserId,
      savedName,
      phone,
      category,
      callCount,
      lastCallAt: callCount > 0 ? interactionTs : null,
      addedAt: interactionTs,
    });

    const cappedSms = Math.min(smsCount, 500);
    for (let s = 0; s < cappedSms; s += 1) {
      smsLogs.push({
        id: `s-csv-${now}-${rowIdx}-${s}`,
        ownerUserId,
        contactId,
        direction: s % 2 === 0 ? 'inbound' : 'outbound',
        snippet: 'Imported CSV SMS',
        timestamp: interactionTs,
      });
    }
  }

  return { contacts, smsLogs };
}

export function mergeImportedContacts(
  existingContacts: ContactRecord[],
  existingSms: SmsMessage[],
  newContacts: ContactRecord[],
  newSms: SmsMessage[],
): { contacts: ContactRecord[]; smsLogs: SmsMessage[] } {
  const byKey = new Map<string, ContactRecord>();
  const idRemap = new Map<string, string>();

  for (const c of existingContacts) {
    const key = normalizePhoneKey(c.phone);
    byKey.set(key, c);
    idRemap.set(c.id, c.id);
  }

  for (const nc of newContacts) {
    const key = normalizePhoneKey(nc.phone);
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, nc);
      idRemap.set(nc.id, nc.id);
    } else {
      idRemap.set(nc.id, prev.id);
      const mergedLastCall =
        prev.lastCallAt !== null && nc.lastCallAt !== null
          ? Math.max(prev.lastCallAt, nc.lastCallAt)
          : (nc.lastCallAt ?? prev.lastCallAt);
      byKey.set(key, {
        ...prev,
        savedName: nc.savedName || prev.savedName,
        phone: nc.phone || prev.phone,
        category: nc.category || prev.category,
        callCount: prev.callCount + nc.callCount,
        lastCallAt: mergedLastCall,
      });
    }
  }

  const mergedContacts = Array.from(byKey.values());
  const validContactIds = new Set(mergedContacts.map((c) => c.id));
  const mergedSms = [...existingSms];
  const seenSmsIds = new Set(existingSms.map((m) => m.id));

  for (const msg of newSms) {
    const targetContactId = idRemap.get(msg.contactId) ?? msg.contactId;
    if (!validContactIds.has(targetContactId)) continue;
    if (seenSmsIds.has(msg.id)) continue;
    seenSmsIds.add(msg.id);
    mergedSms.push({
      ...msg,
      contactId: targetContactId,
    });
  }

  return { contacts: mergedContacts, smsLogs: mergedSms };
}

export function exportContactsToVcf(contacts: ContactRecord[]): string {
  const escapeVcf = (val: string) =>
    val.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

  return contacts
    .map((c) =>
      [
        'BEGIN:VCARD',
        'VERSION:3.0',
        `FN:${escapeVcf(c.savedName)}`,
        `N:${escapeVcf(c.savedName)};;;;`,
        `TEL;TYPE=CELL:${c.phone.trim()}`,
        `CATEGORIES:${escapeVcf(c.category)}`,
        'END:VCARD',
      ].join('\r\n'),
    )
    .join('\r\n');
}

export function matchMemoryClue(
  entries: CacheEntry[],
  clue: string,
  ownerUserId: string,
): CacheEntry[] {
  const trimmed = clue.trim();
  if (trimmed.length < 3) return [];

  const lower = trimmed.toLowerCase();
  const clueDigits = trimmed.replace(/\D/g, '');

  const matches: CacheEntry[] = [];
  for (const entry of entries) {
    if (entry.ownerUserId !== ownerUserId) continue;
    const nameMatch = entry.savedName.toLowerCase().includes(lower);
    const phoneDigits = entry.phone.replace(/\D/g, '');
    const phoneMatch = clueDigits.length >= 3 && phoneDigits.includes(clueDigits);
    if (nameMatch || phoneMatch) {
      matches.push(entry);
      if (matches.length >= 5) break;
    }
  }
  return matches;
}

export function getRecoveryTiming(
  request: RecoveryRequest,
  now = Date.now(),
): { isUnlocked: boolean; remainingMs: number; unlockAt: number } {
  const remainingMs = Math.max(0, request.unlockAt - now);
  const isUnlocked =
    remainingMs === 0 || request.status === 'released' || request.status === 'fulfilled';
  return {
    isUnlocked,
    remainingMs,
    unlockAt: request.unlockAt,
  };
}
