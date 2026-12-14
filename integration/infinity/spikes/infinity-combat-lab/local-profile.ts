import { ACCORD_JOURNAL_BACKUP_KEY, ACCORD_JOURNAL_KEY, COVENANT_KEY, createCovenant, createJournal, decodeCovenant, ECLIPSE_JOURNAL_BACKUP_KEY, ECLIPSE_JOURNAL_KEY, FOUNDRY_JOURNAL_KEY, JOURNAL_BACKUP_KEY, JOURNAL_KEY, LEGACY_JOURNAL_KEY, type Choice, type Covenant, type Journal } from '../infinity-core/covenant.ts';
import { loadJournal, writeJournal } from '../infinity-core/journal-store.ts';

export function localProfile() {
  let covenant: Covenant | null = null;
  let journal: Journal | null = null;
  let status = '';
  let writable = true;
  let expected: string | null = null;
  let lastGood: string | null = null;

  function resume(event: Covenant) {
    journal = createJournal(event);
    const loaded = loadJournal(localStorage, event);
    journal = loaded.journal;
    expected = loaded.current;
    lastGood = JSON.stringify(journal);
    if (loaded.recovered) status = 'Recovered the previous valid checkpoint.';
  }

  try {
    const event = localStorage.getItem(COVENANT_KEY);
    if (event) {
      covenant = decodeCovenant(JSON.parse(event));
      resume(covenant);
    } else if ([JOURNAL_KEY, JOURNAL_BACKUP_KEY, ECLIPSE_JOURNAL_KEY, ECLIPSE_JOURNAL_BACKUP_KEY, ACCORD_JOURNAL_KEY, ACCORD_JOURNAL_BACKUP_KEY, FOUNDRY_JOURNAL_KEY, LEGACY_JOURNAL_KEY]
      .some(key => localStorage.getItem(key) !== null)) {
      throw new Error('Journal identity missing');
    }
  } catch {
    writable = false;
    status = 'Local progress could not be loaded. Existing data will be kept.';
  }

  function save() {
    if (!writable || !covenant || !journal) return;
    try {
      expected = writeJournal(localStorage, covenant, journal, expected, lastGood);
      lastGood = expected;
    } catch {
      writable = false;
      status = 'Local saving unavailable or changed in another tab. This session can continue.';
    }
  }

  function choose(choice: Choice) {
    if (covenant) return;
    try {
      const existing = localStorage.getItem(COVENANT_KEY);
      if (existing) {
        covenant = decodeCovenant(JSON.parse(existing));
        resume(covenant);
        return;
      }
    } catch {
      writable = false;
      status ||= 'Local saving unavailable. Progress lasts for this session.';
      if (covenant && journal) return;
    }
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
    const id = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    covenant = createCovenant(id, choice);
    journal = createJournal(covenant);
    try {
      if (writable) localStorage.setItem(COVENANT_KEY, JSON.stringify(covenant));
    } catch {
      writable = false;
      status = 'Local saving unavailable. Progress lasts for this session.';
    }
    save();
  }

  return {
    choose,
    get covenant() { return covenant; },
    get journal() { return journal; },
    get status() { return status; },
    save,
  };
}
