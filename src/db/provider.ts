import path from 'path';
import type { CacheEntry } from '../lib/types';
import { EchoscopeDatabase } from './database';
import { SupabaseDatabase } from './supabase';
import type { EchoscopeStore } from './types';

let cachedStore: EchoscopeStore | null = null;

export function getStore(options: {
  dataDir: string;
  encryptCacheEntry: (entry: CacheEntry) => CacheEntry;
}): EchoscopeStore {
  if (cachedStore) return cachedStore;

  const supabaseUrl = (process.env.SUPABASE_URL || '').trim();
  const supabaseServiceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

  if (
    supabaseUrl &&
    supabaseServiceKey &&
    !supabaseUrl.includes('MY_SUPABASE') &&
    !supabaseServiceKey.includes('MY_SUPABASE')
  ) {
    cachedStore = new SupabaseDatabase(supabaseUrl, supabaseServiceKey);
    return cachedStore;
  }

  if (process.env.VERCEL) {
    throw new Error(
      'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in Vercel Environment Variables.',
    );
  }

  const sqliteFile = path.join(options.dataDir, 'echoscope.db');
  const legacyJsonFile = path.join(options.dataDir, 'system-db.json');
  const sqliteDb = new EchoscopeDatabase(sqliteFile);
  sqliteDb.migrateLegacyJsonIfNeeded(legacyJsonFile, options.encryptCacheEntry);
  cachedStore = sqliteDb;
  return cachedStore;
}
