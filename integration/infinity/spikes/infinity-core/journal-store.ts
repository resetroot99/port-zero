import { ACCORD_JOURNAL_BACKUP_KEY, ACCORD_JOURNAL_KEY, createJournal, decodeJournal, ECLIPSE_JOURNAL_BACKUP_KEY, ECLIPSE_JOURNAL_KEY, FOUNDRY_JOURNAL_KEY, JOURNAL_BACKUP_KEY, JOURNAL_KEY, LEGACY_JOURNAL_KEY, type Covenant, type Journal } from './covenant.ts';

export type JournalStorage = Pick<Storage, 'getItem' | 'setItem'>;

export function loadJournal(storage: JournalStorage, covenant: Covenant) {
  const current = storage.getItem(JOURNAL_KEY);
  if (current !== null) {
    try {
      return { journal: decodeJournal(JSON.parse(current), covenant), current, recovered: false };
    } catch {
      const previous = storage.getItem(JOURNAL_BACKUP_KEY);
      if (previous === null) throw new Error('No valid journal checkpoint');
      return { journal: decodeJournal(JSON.parse(previous), covenant), current, recovered: true };
    }
  }
  const previous = storage.getItem(JOURNAL_BACKUP_KEY);
  if (previous !== null) return { journal: decodeJournal(JSON.parse(previous), covenant), current, recovered: true };
  for (const [key, backupKey] of [[ECLIPSE_JOURNAL_KEY, ECLIPSE_JOURNAL_BACKUP_KEY], [ACCORD_JOURNAL_KEY, ACCORD_JOURNAL_BACKUP_KEY]]) {
    const older = storage.getItem(key);
    const backup = storage.getItem(backupKey);
    if (older !== null) {
      try {
        return { journal: decodeJournal(JSON.parse(older), covenant), current, recovered: false };
      } catch {
        if (backup === null) throw new Error('No valid prior checkpoint');
      }
    }
    if (backup !== null) return { journal: decodeJournal(JSON.parse(backup), covenant), current, recovered: true };
  }
  const old = storage.getItem(FOUNDRY_JOURNAL_KEY) ?? storage.getItem(LEGACY_JOURNAL_KEY);
  return { journal: old === null ? createJournal(covenant) : decodeJournal(JSON.parse(old), covenant), current, recovered: false };
}

export function writeJournal(storage: JournalStorage, covenant: Covenant, journal: Journal, expected: string | null, lastGood: string | null) {
  const serialized = JSON.stringify(decodeJournal(journal, covenant));
  if (storage.getItem(JOURNAL_KEY) !== expected) throw new Error('Journal changed in another session');
  if (serialized === expected) return serialized;
  if (lastGood !== null) storage.setItem(JOURNAL_BACKUP_KEY, lastGood);
  storage.setItem(JOURNAL_KEY, serialized);
  return serialized;
}
