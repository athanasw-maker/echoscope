import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { analyzeContacts } from '../lib/analyzer';
import type { SystemDatabase, UserWorkspaceRecord } from '../lib/types';
import { EchoscopeDatabase } from './database';

test('EchoscopeDatabase initializes tables, persists users/sessions/contacts/cache/recovery, and restores entries', async () => {
  const db = new EchoscopeDatabase(':memory:');
  const now = 1_795_000_000_000;

  const user: UserWorkspaceRecord = {
    profile: {
      userId: 'u-sql-1',
      userName: 'Amina SQL',
      email: 'amina.sql@example.com',
      deviceType: 'Android',
      deviceModel: 'Pixel 9',
      lastSyncedAt: now,
    },
    authProvider: 'local',
    passwordHash: 'salt:hash',
    cachePinHash: 'pinsalt:pinhash',
    contacts: [],
    smsLogs: [],
    cache: [],
    recoveryRequests: [],
    lastAnalysis: analyzeContacts([], [], 14, now),
  };

  await db.registerUserAndSession(user, 'tok-1');

  const byEmail = await db.getUserByEmail('AMINA.SQL@EXAMPLE.COM');
  assert.equal(byEmail?.profile.userId, 'u-sql-1');

  const session = await db.getSession('tok-1');
  assert.equal(session?.workspace.profile.userName, 'Amina SQL');
  assert.equal(session?.cacheUnlockedUntil, 0);

  await db.setSessionCacheUnlockedUntil('tok-1', now + 600_000);
  const unlockedSession = await db.getSession('tok-1');
  assert.equal(unlockedSession?.cacheUnlockedUntil, now + 600_000);

  const contactA = {
    id: 'c-1',
    ownerUserId: 'u-sql-1',
    savedName: 'Baba',
    phone: '+255712000003',
    category: 'Imported CSV',
    callCount: 90,
    lastCallAt: now,
    addedAt: now - 1000,
  };
  const contactB = {
    id: 'c-2',
    ownerUserId: 'u-sql-1',
    savedName: 'Juma',
    phone: '+255712000002',
    category: 'Imported CSV',
    callCount: 10,
    lastCallAt: now - 20 * 86_400_000,
    addedAt: now - 20 * 86_400_000,
  };
  const smsB = {
    id: 's-2',
    ownerUserId: 'u-sql-1',
    contactId: 'c-2',
    direction: 'inbound' as const,
    snippet: 'Hello',
    timestamp: now - 20 * 86_400_000,
  };

  const summary = analyzeContacts([contactA, contactB], [smsB], 14, now);
  await db.replaceContactsAndSms('u-sql-1', [contactA, contactB], [smsB], now, summary);

  const afterImport = await db.getUserById('u-sql-1');
  assert.equal(afterImport?.contacts.length, 2);
  assert.equal(afterImport?.smsLogs.length, 1);

  await db.pruneContactsToCache(
    'u-sql-1',
    [contactA],
    [
      {
        id: 'cache-c2',
        ownerUserId: 'u-sql-1',
        savedName: 'enc:v1:abc:def:ghi',
        phone: 'enc:v1:abc:def:jkl',
        category: 'Imported CSV',
        deletedAt: now,
        daysInactiveAtDeletion: 20,
        interactionPctAtDeletion: 10,
        totalInteractionsAtDeletion: 11,
        ownerUserName: 'Amina SQL',
        deviceType: 'Android',
        deviceModel: 'Pixel 9',
        timeframeUsedDays: 14,
      },
    ],
    analyzeContacts([contactA], [], 14, now),
  );

  const afterPrune = await db.getUserById('u-sql-1');
  assert.equal(afterPrune?.contacts.length, 1);
  assert.equal(afterPrune?.smsLogs.length, 0);
  assert.equal(afterPrune?.cache.length, 1);

  await db.restoreCacheEntryToContact(
    'u-sql-1',
    'cache-c2',
    contactB,
    analyzeContacts([contactA, contactB], [], 14, now),
  );
  const afterRestore = await db.getUserById('u-sql-1');
  assert.equal(afterRestore?.contacts.length, 2);
  assert.equal(afterRestore?.cache.length, 0);

  await db.createRecoveryRequest({
    id: 'req-1',
    ownerUserId: 'u-sql-1',
    requesterUserName: 'Amina SQL',
    deviceType: 'Android',
    deviceModel: 'Pixel 9',
    reason: 'Forgot PIN',
    requestedAt: now,
    waitHoursApplied: 1,
    unlockAt: now + 3_600_000,
    status: 'pending',
  });
  await db.updateRecoverySearchResult('req-1', 'u-sql-1', 'Juma', 1, 'fulfilled');

  const afterRecovery = await db.getUserById('u-sql-1');
  assert.equal(afterRecovery?.recoveryRequests[0].status, 'fulfilled');
  assert.equal(afterRecovery?.recoveryRequests[0].matchedCount, 1);

  await db.deleteSession('tok-1');
  assert.equal(await db.getSession('tok-1'), null);

  db.close();
});

test('EchoscopeDatabase migrates legacy JSON file once on startup', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'echo-db-'));
  const jsonPath = path.join(tmpDir, 'system-db.json');
  const sqlitePath = path.join(tmpDir, 'echoscope.db');
  const now = 1_795_000_000_000;

  const legacy: SystemDatabase = {
    users: {
      'u-legacy': {
        profile: {
          userId: 'u-legacy',
          userName: 'Legacy User',
          email: 'legacy@example.com',
          deviceType: 'iPhone',
          deviceModel: 'iPhone 15',
          lastSyncedAt: now,
        },
        authProvider: 'local',
        passwordHash: 's:h',
        cachePinHash: null,
        contacts: [
          {
            id: 'c-leg-1',
            ownerUserId: 'u-legacy',
            savedName: 'Mama',
            phone: '+255712333444',
            category: 'Family',
            callCount: 5,
            lastCallAt: now,
            addedAt: now,
          },
        ],
        smsLogs: [],
        cache: [],
        recoveryRequests: [],
        lastAnalysis: null,
      },
    },
    sessions: {
      'tok-legacy': 'u-legacy',
    },
  };

  fs.writeFileSync(jsonPath, JSON.stringify(legacy), 'utf-8');

  const db = new EchoscopeDatabase(sqlitePath);
  const migrated = db.migrateLegacyJsonIfNeeded(jsonPath, (e) => e);
  assert.equal(migrated, true);

  const session = await db.getSession('tok-legacy');
  assert.equal(session?.workspace.profile.email, 'legacy@example.com');
  assert.equal(session?.workspace.contacts.length, 1);

  const secondRun = db.migrateLegacyJsonIfNeeded(jsonPath, (e) => e);
  assert.equal(secondRun, false);

  db.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});
