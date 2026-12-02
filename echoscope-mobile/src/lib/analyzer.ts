import type {
  AnalysisSummary,
  AnalyzedContact,
  AndroidPhoneContactInput,
  CacheEntry,
  ContactRecord,
  MemoryMatchResult,
  RecoveryRequest,
  SmsMessage,
  TimeframeDays,
  UserDeviceProfile,
} from './types';

const MS_PER_DAY = 24 * 60 * 60 * 1000;
export const PIN_REGEX = /^\d{4,8}$/;

export function isValidPin(pin: string): boolean {
  return PIN_REGEX.test(pin.trim());
}

export function cleanPhoneNumber(raw: string): string {
  return String(raw || '').replace(/[^\d+]/g, '').trim();
}

export function analyzeContacts(
  contacts: ContactRecord[],
  smsLogs: SmsMessage[],
  timeframeDays: TimeframeDays,
  referenceNowMs: number = Date.now(),
): AnalysisSummary {
  const smsByContact = new Map<string, SmsMessage[]>();
  for (const msg of smsLogs) {
    const list = smsByContact.get(msg.contactId) ?? [];
    list.push(msg);
    smsByContact.set(msg.contactId, list);
  }

  const rawRows = contacts.map((contact) => {
    const messages = smsByContact.get(contact.id) ?? [];
    let inboundSms = 0;
    let outboundSms = 0;
    let latestSmsAt: number | null = null;

    for (const m of messages) {
      if (m.direction === 'inbound') inboundSms += 1;
      else outboundSms += 1;
      if (latestSmsAt === null || m.timestamp > latestSmsAt) {
        latestSmsAt = m.timestamp;
      }
    }

    const smsCount = messages.length;
    const totalInteractions = smsCount + contact.callCount;

    let lastInteractionAt: number | null = contact.lastCallAt;
    if (latestSmsAt !== null && (lastInteractionAt === null || latestSmsAt > lastInteractionAt)) {
      lastInteractionAt = latestSmsAt;
    }

    const effectiveTimestamp = lastInteractionAt ?? contact.addedAt;
    const daysSinceLastContact = Math.max(
      0,
      Math.floor((referenceNowMs - effectiveTimestamp) / MS_PER_DAY),
    );
    const isInactive = daysSinceLastContact >= timeframeDays;

    return {
      contact,
      smsCount,
      inboundSms,
      outboundSms,
      callCount: contact.callCount,
      totalInteractions,
      lastInteractionAt,
      daysSinceLastContact,
      isInactive,
    };
  });

  const grandTotalInteractions = rawRows.reduce((acc, row) => acc + row.totalInteractions, 0);

  const results: AnalyzedContact[] = rawRows
    .map((row) => {
      const sharePct =
        grandTotalInteractions > 0
          ? Number(((row.totalInteractions / grandTotalInteractions) * 100).toFixed(1))
          : 0;

      let tier: AnalyzedContact['tier'] = 'Occasional';
      if (row.isInactive) {
        tier = 'Inactive';
      } else if (sharePct >= 10 || row.totalInteractions >= 20) {
        tier = 'Frequent';
      }

      return {
        ...row,
        sharePct,
        tier,
      };
    })
    .sort((a, b) => b.sharePct - a.sharePct || a.daysSinceLastContact - b.daysSinceLastContact);

  const inactiveCount = results.filter((r) => r.isInactive).length;
  const top = results[0] ?? null;

  return {
    timeframeDays,
    analyzedAt: referenceNowMs,
    totalContacts: results.length,
    totalInteractions: grandTotalInteractions,
    inactiveCount,
    activeCount: results.length - inactiveCount,
    topContactName: top ? top.contact.savedName : null,
    topContactPct: top ? top.sharePct : 0,
    results,
  };
}

export function pruneInactiveContacts(
  contacts: ContactRecord[],
  smsLogs: SmsMessage[],
  timeframeDays: TimeframeDays,
  profile: UserDeviceProfile,
  referenceNowMs: number = Date.now(),
): {
  remainingContacts: ContactRecord[];
  prunedEntries: CacheEntry[];
  summary: AnalysisSummary;
} {
  const userContacts = contacts.filter((c) => c.ownerUserId === profile.userId);
  const userSms = smsLogs.filter((m) => m.ownerUserId === profile.userId);
  const summary = analyzeContacts(userContacts, userSms, timeframeDays, referenceNowMs);
  const inactiveIds = new Set(summary.results.filter((r) => r.isInactive).map((r) => r.contact.id));

  const remainingContacts: ContactRecord[] = [];
  const prunedEntries: CacheEntry[] = [];

  for (const item of summary.results) {
    if (inactiveIds.has(item.contact.id)) {
      prunedEntries.push({
        id: `cache-${item.contact.id}-${referenceNowMs}`,
        ownerUserId: profile.userId,
        savedName: item.contact.savedName,
        phone: item.contact.phone,
        category: item.contact.category,
        deletedAt: referenceNowMs,
        daysInactiveAtDeletion: item.daysSinceLastContact,
        interactionPctAtDeletion: item.sharePct,
        totalInteractionsAtDeletion: item.totalInteractions,
        ownerUserName: profile.userName,
        deviceType: profile.deviceType,
        deviceModel: profile.deviceModel,
        timeframeUsedDays: timeframeDays,
      });
    } else {
      remainingContacts.push(item.contact);
    }
  }

  return { remainingContacts, prunedEntries, summary };
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function diceSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;

  const bigramsA = new Map<string, number>();
  for (let i = 0; i < a.length - 1; i++) {
    const gram = a.slice(i, i + 2);
    bigramsA.set(gram, (bigramsA.get(gram) ?? 0) + 1);
  }

  let intersection = 0;
  for (let i = 0; i < b.length - 1; i++) {
    const gram = b.slice(i, i + 2);
    const count = bigramsA.get(gram) ?? 0;
    if (count > 0) {
      intersection += 1;
      bigramsA.set(gram, count - 1);
    }
  }

  return (2 * intersection) / (a.length - 1 + (b.length - 1));
}

function isSubsequence(needle: string, haystack: string): boolean {
  if (!needle) return false;
  let i = 0;
  for (let j = 0; j < haystack.length && i < needle.length; j++) {
    if (needle[i] === haystack[j]) i += 1;
  }
  return i === needle.length;
}

export function matchMemoryClue(
  clue: string,
  entries: CacheEntry[],
  ownerUserId?: string,
): MemoryMatchResult[] {
  const normalizedClue = normalizeText(clue);
  const digitsOnlyClue = clue.replace(/\D/g, '');

  if (normalizedClue.length < 3 && digitsOnlyClue.length < 3) {
    return [];
  }

  const scopedEntries = ownerUserId
    ? entries.filter((e) => e.ownerUserId === ownerUserId)
    : entries;

  const clueTokens = normalizedClue.split(' ').filter((t) => t.length >= 2);
  const matches: MemoryMatchResult[] = [];

  for (const entry of scopedEntries) {
    const normName = normalizeText(entry.savedName);
    const nameTokens = normName.split(' ').filter(Boolean);
    const normDigits = entry.phone.replace(/\D/g, '');

    if (digitsOnlyClue.length >= 3 && normDigits.endsWith(digitsOnlyClue)) {
      matches.push({ entry, score: 96, matchReason: 'Phone suffix match' });
      continue;
    }

    if (normName === normalizedClue) {
      matches.push({ entry, score: 100, matchReason: 'Exact name match' });
      continue;
    }

    if (normalizedClue.length >= 3 && normName.includes(normalizedClue)) {
      matches.push({ entry, score: 90, matchReason: 'Word match' });
      continue;
    }

    let bestTokenScore = 0;
    let bestReason: MemoryMatchResult['matchReason'] = 'Similar spelling';

    for (const cTok of clueTokens) {
      for (const nTok of nameTokens) {
        if (nTok.startsWith(cTok) || nTok.includes(cTok)) {
          if (85 > bestTokenScore) {
            bestTokenScore = 85;
            bestReason = 'Word match';
          }
        } else {
          const sim = diceSimilarity(cTok, nTok);
          if (sim >= 0.45) {
            const score = Math.round(sim * 82);
            if (score > bestTokenScore) {
              bestTokenScore = score;
              bestReason = 'Similar spelling';
            }
          } else if (cTok.length >= 3 && isSubsequence(cTok, nTok)) {
            const ratio = cTok.length / nTok.length;
            if (ratio >= 0.5) {
              const score = Math.round(58 + ratio * 20);
              if (score > bestTokenScore) {
                bestTokenScore = score;
                bestReason = 'Similar spelling';
              }
            }
          }
        }
      }
    }

    const wholeDice = diceSimilarity(
      normalizedClue.replace(/\s+/g, ''),
      normName.replace(/\s+/g, ''),
    );
    if (wholeDice >= 0.48) {
      const score = Math.round(wholeDice * 84);
      if (score > bestTokenScore) {
        bestTokenScore = score;
        bestReason = 'Similar spelling';
      }
    }

    if (bestTokenScore >= 46) {
      matches.push({ entry, score: bestTokenScore, matchReason: bestReason });
    }
  }

  return matches.sort((a, b) => b.score - a.score).slice(0, 5);
}

export function getRecoveryTiming(
  request: Pick<RecoveryRequest, 'status' | 'unlockAt'>,
  nowMs: number = Date.now(),
): {
  isUnlocked: boolean;
  remainingMs: number;
  formattedRemaining: string;
} {
  if (request.status === 'released' || request.status === 'fulfilled' || nowMs >= request.unlockAt) {
    return { isUnlocked: true, remainingMs: 0, formattedRemaining: '00:00:00' };
  }

  const remainingMs = Math.max(0, request.unlockAt - nowMs);
  const totalSeconds = Math.ceil(remainingMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    isUnlocked: false,
    remainingMs,
    formattedRemaining: `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`,
  };
}

export function exportContactsToVcf(contacts: Pick<ContactRecord, 'savedName' | 'phone'>[]): string {
  return contacts
    .map((c) => {
      const safeName = c.savedName.replace(/[\r\n]+/g, ' ').trim();
      const safePhone = cleanPhoneNumber(c.phone);
      return `BEGIN:VCARD\nVERSION:3.0\nFN:${safeName}\nTEL:${safePhone}\nEND:VCARD`;
    })
    .join('\n');
}

export function mergeImportedContacts(
  existingContacts: ContactRecord[],
  existingSms: SmsMessage[],
  importedContacts: ContactRecord[],
  importedSms: SmsMessage[],
): { contacts: ContactRecord[]; smsLogs: SmsMessage[] } {
  const byPhone = new Map<string, ContactRecord>();
  const replacedIds = new Set<string>();

  for (const existing of existingContacts) {
    const key = cleanPhoneNumber(existing.phone) || existing.id;
    byPhone.set(key, existing);
  }

  for (const incoming of importedContacts) {
    const key = cleanPhoneNumber(incoming.phone) || incoming.id;
    const prev = byPhone.get(key);
    if (prev) {
      replacedIds.add(prev.id);
    }
    byPhone.set(key, incoming);
  }

  const keptSms = existingSms.filter((m) => !replacedIds.has(m.contactId));
  return {
    contacts: Array.from(byPhone.values()),
    smsLogs: [...importedSms, ...keptSms],
  };
}

export function parseImportedContacts(
  rawText: string,
  ownerUserId: string,
  nowMs: number = Date.now(),
): { contacts: ContactRecord[]; smsLogs: SmsMessage[] } {
  const trimmed = rawText.replace(/^\uFEFF/, '').trim();
  if (!trimmed || !ownerUserId) {
    return { contacts: [], smsLogs: [] };
  }

  const contacts: ContactRecord[] = [];
  const smsLogs: SmsMessage[] = [];

  if (/BEGIN:VCARD/i.test(trimmed)) {
    const cards = trimmed.split(/END:VCARD/i);
    cards.forEach((card, idx) => {
      const fnMatch = card.match(/FN[^:]*:(.+)/i);
      const telMatch = card.match(/TEL[^:]*:(.+)/i);
      if (fnMatch && telMatch) {
        const savedName = fnMatch[1].trim();
        const phone = cleanPhoneNumber(telMatch[1]);
        if (!savedName || !phone) return;
        const id = `imp-vcf-${nowMs}-${idx}`;
        const daysAgo = (idx * 5) % 35;
        const ts = nowMs - daysAgo * MS_PER_DAY;
        contacts.push({
          id,
          ownerUserId,
          savedName,
          phone,
          category: 'Imported VCF',
          callCount: Math.max(1, 5 - (idx % 4)),
          lastCallAt: ts,
          addedAt: ts - 10 * MS_PER_DAY,
        });
        smsLogs.push({
          id: `imp-sms-${id}-0`,
          ownerUserId,
          contactId: id,
          direction: 'inbound',
          snippet: `Imported contact record for ${savedName}`,
          timestamp: ts,
        });
      }
    });
    return { contacts, smsLogs };
  }

  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
  lines.forEach((line, idx) => {
    if (idx === 0 && line.toLowerCase().includes('name') && line.toLowerCase().includes('phone')) {
      return;
    }
    const parts = line.split(',').map((p) => p.trim());
    if (parts.length >= 2 && parts[0] && parts[1]) {
      const savedName = parts[0];
      const phone = cleanPhoneNumber(parts[1]);
      if (!phone) return;
      const smsCount = Math.max(0, parseInt(parts[2] ?? '0', 10) || 0);
      const callCount = Math.max(0, parseInt(parts[3] ?? '0', 10) || 0);
      const daysAgo = Math.max(0, parseInt(parts[4] ?? '0', 10) || 0);
      const ts = nowMs - daysAgo * MS_PER_DAY;
      const id = `imp-csv-${nowMs}-${idx}`;

      contacts.push({
        id,
        ownerUserId,
        savedName,
        phone,
        category: 'Imported CSV',
        callCount,
        lastCallAt: ts,
        addedAt: ts - 15 * MS_PER_DAY,
      });

      const cappedSms = Math.min(smsCount, 200);
      for (let m = 0; m < cappedSms; m++) {
        smsLogs.push({
          id: `imp-sms-${id}-${m}`,
          ownerUserId,
          contactId: id,
          direction: m % 2 === 0 ? 'outbound' : 'inbound',
          snippet: `Imported interaction #${m + 1} with ${savedName}`,
          timestamp: ts - m * 3600 * 1000,
        });
      }
    }
  });

  return { contacts, smsLogs };
}

export function convertAndroidContactsToRawCsv(
  androidContacts: AndroidPhoneContactInput[],
): string {
  const seenPhones = new Set<string>();
  const rows: string[] = ['Name,Phone,SMSCount,CallCount,DaysAgo'];

  for (const person of androidContacts) {
    const rawName = (person.name ?? '')
      .replace(/[\r\n,]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const firstPhone = person.phoneNumbers?.find((p) => cleanPhoneNumber(p.number ?? '').length >= 4);
    const phone = cleanPhoneNumber(firstPhone?.number ?? '');
    if (!rawName || !phone || seenPhones.has(phone)) continue;
    seenPhones.add(phone);
    // Android READ_CONTACTS does not include SMS/call counts; defaults to 0,1,0 until user edits CSV.
    rows.push(`${rawName},${phone},0,1,0`);
  }

  return rows.length > 1 ? rows.join('\n') : '';
}

export const SAMPLE_CSV = `Name,Phone,SMSCount,CallCount,DaysAgo
Amina,+255712000001,120,45,1
Juma,+255712000002,30,10,20
Baba,+255712000003,200,90,0
Rafiki Zamani,+255712000004,2,0,45
Mteja Zamani,+255712000005,0,1,60`;
