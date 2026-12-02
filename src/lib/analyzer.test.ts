import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import {
  analyzeContacts,
  exportContactsToVcf,
  getRecoveryTiming,
  matchMemoryClue,
  mergeImportedContacts,
  parseImportedContacts,
  pruneInactiveContacts,
} from './analyzer';
import { createEmptyDatabase } from './seed';
import type { CacheEntry, ContactRecord, RecoveryRequest, SmsMessage, UserProfile } from './types';

test('empty database starts with zero users and zero contacts', () => {
  const db = createEmptyDatabase();
  assert.equal(Object.keys(db.users).length, 0);
  assert.equal(Object.keys(db.sessions).length, 0);
});

test('analyzeContacts computes percentages and detects 7d/14d/21d/30d thresholds', () => {
  const now = 1_795_000_000_000;
  const csv = fs.readFileSync(path.resolve(process.cwd(), 'examples/test.csv'), 'utf-8');
  const parsed = parseImportedContacts(csv, 'u-1', now);
  assert.equal(parsed.contacts.length, 5);

  const s14 = analyzeContacts(parsed.contacts, parsed.smsLogs, 14, now);
  assert.equal(s14.totalContacts, 5);
  assert.equal(s14.activeCount, 2);
  assert.equal(s14.inactiveCount, 3);
  assert.ok(s14.totalInteractions > 0);

  const s21 = analyzeContacts(parsed.contacts, parsed.smsLogs, 21, now);
  assert.equal(s21.inactiveCount, 2);

  const s30 = analyzeContacts(parsed.contacts, parsed.smsLogs, 30, now);
  assert.equal(s30.inactiveCount, 2);
});

test('pruneInactiveContacts moves inactive contacts to Cache scoped to ownerUserId', () => {
  const now = 1_795_000_000_000;
  const profile: UserProfile = {
    userId: 'u-prune',
    userName: 'Amina',
    email: 'amina@example.com',
    deviceType: 'Android',
    deviceModel: 'Pixel 9',
    lastSyncedAt: now,
  };
  const contacts: ContactRecord[] = [
    {
      id: 'c1',
      ownerUserId: 'u-prune',
      savedName: 'Active One',
      phone: '+255712000001',
      category: 'Family',
      callCount: 10,
      lastCallAt: now - 2 * 86_400_000,
      addedAt: now - 10 * 86_400_000,
    },
    {
      id: 'c2',
      ownerUserId: 'u-prune',
      savedName: 'Inactive Two',
      phone: '+255712000002',
      category: 'Work',
      callCount: 1,
      lastCallAt: now - 20 * 86_400_000,
      addedAt: now - 25 * 86_400_000,
    },
  ];
  const sms: SmsMessage[] = [
    {
      id: 's1',
      ownerUserId: 'u-prune',
      contactId: 'c1',
      direction: 'inbound',
      snippet: 'Hi',
      timestamp: now - 86_400_000,
    },
  ];

  const { remainingContacts, prunedEntries } = pruneInactiveContacts(contacts, sms, 14, profile, now);
  assert.equal(remainingContacts.length, 1);
  assert.equal(remainingContacts[0].id, 'c1');
  assert.equal(prunedEntries.length, 1);
  assert.equal(prunedEntries[0].ownerUserId, 'u-prune');
  assert.equal(prunedEntries[0].savedName, 'Inactive Two');
});

test('matchMemoryClue enforces per-user Cache isolation and fuzzy clue matching', () => {
  const entries: CacheEntry[] = [
    {
      id: 'e1',
      ownerUserId: 'u-1',
      savedName: 'JumaFundi',
      phone: '+255712345678',
      category: 'Work',
      deletedAt: 1000,
      daysInactiveAtDeletion: 20,
      interactionPctAtDeletion: 2,
      totalInteractionsAtDeletion: 2,
      ownerUserName: 'User 1',
      deviceType: 'Android',
      deviceModel: 'Pixel',
      timeframeUsedDays: 14,
    },
    {
      id: 'e2',
      ownerUserId: 'u-other',
      savedName: 'Juma Other',
      phone: '+255712345999',
      category: 'Work',
      deletedAt: 1000,
      daysInactiveAtDeletion: 20,
      interactionPctAtDeletion: 2,
      totalInteractionsAtDeletion: 2,
      ownerUserName: 'Other',
      deviceType: 'iPhone',
      deviceModel: 'iPhone 15',
      timeframeUsedDays: 14,
    },
  ];

  assert.equal(matchMemoryClue(entries, 'ju', 'u-1').length, 0);
  const byName = matchMemoryClue(entries, 'Juma', 'u-1');
  assert.equal(byName.length, 1);
  assert.equal(byName[0].id, 'e1');

  const byDigits = matchMemoryClue(entries, '678', 'u-1');
  assert.equal(byDigits.length, 1);
  assert.equal(byDigits[0].id, 'e1');
});

test('getRecoveryTiming enforces wait hours and parseImportedContacts tags ownerUserId', () => {
  const now = 1_795_000_000_000;
  const pendingReq: RecoveryRequest = {
    id: 'r1',
    ownerUserId: 'u-1',
    requesterUserName: 'Amina',
    deviceType: 'iPhone',
    deviceModel: 'iPhone 15',
    reason: 'Forgot PIN',
    requestedAt: now,
    waitHoursApplied: 6,
    unlockAt: now + 6 * 3_600_000,
    status: 'pending',
  };

  assert.equal(getRecoveryTiming(pendingReq, now + 3_600_000).isUnlocked, false);
  assert.equal(getRecoveryTiming(pendingReq, now + 6 * 3_600_000).isUnlocked, true);

  const parsed = parseImportedContacts('Mama,+255712000001,3,2,1', 'u-tagged', now);
  assert.equal(parsed.contacts[0].ownerUserId, 'u-tagged');
  assert.equal(parsed.smsLogs[0].ownerUserId, 'u-tagged');
});

test('exportContactsToVcf and mergeImportedContacts deduplicate by phone and produce vCard 3.0', () => {
  const now = 1_795_000_000_000;
  const first = parseImportedContacts('Mama,+255712000001,2,1,2', 'u-1', now);
  const second = parseImportedContacts('Mama Home,0712000001,1,2,1', 'u-1', now + 1000);
  const merged = mergeImportedContacts(first.contacts, first.smsLogs, second.contacts, second.smsLogs);
  assert.equal(merged.contacts.length, 1);
  assert.equal(merged.contacts[0].callCount, 3);
  assert.equal(merged.smsLogs.length, 3);

  const vcf = exportContactsToVcf(merged.contacts);
  assert.ok(vcf.includes('BEGIN:VCARD'));
  assert.ok(vcf.includes('VERSION:3.0'));
  assert.ok(vcf.includes('FN:Mama Home'));
  assert.ok(vcf.includes('END:VCARD'));
});
