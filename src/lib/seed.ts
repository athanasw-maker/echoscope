import type { SystemDatabase } from './types';

export function createEmptyDatabase(): SystemDatabase {
  return {
    users: {},
    sessions: {},
  };
}
