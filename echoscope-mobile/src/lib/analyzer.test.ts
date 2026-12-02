import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SAMPLE_CSV,
  analyzeContacts,
  convertAndroidContactsToRawCsv,
  exportContactsToVcf,
  isValidPin,
  matchMemoryClue,
  parseImportedContacts,
  pruneInactiveContacts,
} from './analyzer';
import type { UserDeviceProfile } from './types';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

const profile: UserDeviceProfile = {
  userId: 'android-u-1',
  userName: 'Amina Hassan',
  email: 'amina@example.com',
  deviceType: 'Android',
  deviceModel: 'Samsung Galaxy A55 · Android 15',
  lastSyncedAt: 1_795_000_000_000,
};

test('isValidPin enforces 4 to 8 digits only', () => {
  assert.equal(isValidPin('1234'), true);
  assert.equal(isValidPin('12345678'), true);
  assert.equal(isValidPin('123'), false);
  assert.equal(isValidPin('123456789'), false);
  assert.equal(isValidPin('12ab'), false);
});

test('SAMPLE_CSV imports 5 contacts and finds 3 inactive at 14-day threshold', () => {
  const now = 1_795_000_000_000;
  const parsed = parseImportedContacts(SAMPLE_CSV, profile.userId, now);
  assert.equal(parsed.contacts.length, 5);

  const summary14 = analyzeContacts(parsed.contacts, parsed.smsLogs, 14, now);
  assert.equal(summary14.totalContacts, 5);
  assert.equal(summary14.inactiveCount, 3);

  const summary30 = analyzeContacts(parsed.contacts, parsed.smsLogs, 30, now);
  assert.equal(summary30.inactiveCount, 2);

  const pruned = pruneInactiveContacts(parsed.contacts, parsed.smsLogs, 14, profile, now);
  assert.equal(pruned.remainingContacts.length, 2);
  assert.equal(pruned.prunedEntries.length, 3);

  const vcf = exportContactsToVcf(pruned.remainingContacts);
  assert.ok(vcf.includes('FN:Baba'));
  assert.ok(vcf.includes('FN:Amina'));
  assert.equal(vcf.includes('FN:Juma'), false);
});

test('matchMemoryClue requires 3+ characters and caps matches at 5', () => {
  const entries = Array.from({ length: 8 }, (_, idx) => ({
    id: `c-${idx}`,
    ownerUserId: profile.userId,
    savedName: `Fundi ${idx + 1}`,
    phone: `+25571200010${idx}`,
    category: 'Services',
    deletedAt: 1_795_000_000_000 - MS_PER_DAY,
    daysInactiveAtDeletion: 25,
    interactionPctAtDeletion: 1,
    totalInteractionsAtDeletion: 2,
    ownerUserName: profile.userName,
    deviceType: profile.deviceType,
    deviceModel: profile.deviceModel,
    timeframeUsedDays: 14 as const,
  }));

  assert.equal(matchMemoryClue('fu', entries, profile.userId).length, 0);
  const results = matchMemoryClue('Fundi', entries, profile.userId);
  assert.equal(results.length, 5);
});

test('convertAndroidContactsToRawCsv converts and deduplicates Android phonebook entries', () => {
  const rawCsv = convertAndroidContactsToRawCsv([
    { name: 'Mama Asha, Nyumbani', phoneNumbers: [{ number: '+255 712 111 222' }] },
    { name: 'Duplicate Asha', phoneNumbers: [{ number: '+255712111222' }] },
    { name: 'No Number Person', phoneNumbers: [] },
    { name: 'Juma Fundi', phoneNumbers: [{ number: '0789444555' }] },
  ]);

  const parsed = parseImportedContacts(rawCsv, profile.userId, 1_795_000_000_000);
  assert.equal(parsed.contacts.length, 2);
  assert.equal(parsed.contacts[0].savedName, 'Mama Asha Nyumbani');
  assert.equal(parsed.contacts[0].phone, '+255712111222');
  assert.equal(parsed.contacts[1].phone, '0789444555');
});
