// One sync with the data repo (BN-R86 to BN-R91), after Tool Ctrl's sync.js. No page code: tested against a fake GitHub.
import { same, mergeDocs, commitMessage, diffDocs } from './core.js';
import { README_PATH, RECORD_PATH, readme } from './github.js';
import { mergeUses } from './inventory.js';

// Changes on this device that GitHub doesn't have yet
export const waiting = (base, local) => (base ? diffDocs(base, local).total : 0);

// base: the labels as last synced; sha: GitHub's version of them. A read-only token never writes (BN-R89).
export async function syncOnce({ gh, repo, local, base, sha, readOnly = false }) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const rem = await gh.readRecord();
    if (rem.error) return { status: 'error', error: rem.error };
    if (rem.missing) {
      if (readOnly) return { status: 'error', error: { kind: 'empty', text: `There are no labels in ${repo} yet, and this token can only read. Connect a device with a write token first.` } };
      const message = `Bin Ctrl: first ${local.labels.length === 1 ? 'label' : 'labels'}`;
      const w = await gh.writeRecord(local, null, message);
      if (w.stale) continue;
      if (w.error) return { status: 'error', error: w.error };
      const rd = await gh.read(README_PATH);
      if (rd.missing) await gh.write(README_PATH, readme(repo), null, 'Bin Ctrl: README');
      return { status: 'synced', record: local, base: local, sha: w.sha, message, wrote: true };
    }
    if (readOnly) return { status: 'synced', record: rem.record, base: rem.record, sha: rem.sha, wrote: false };
    if (rem.old) { // BN-A84: a repo from x0.0.5. Merge as usual, then write the record to its new name once.
      const m = mergeDocs(base, local, rem.record);
      if (m.conflicts.length) return { status: 'conflict', merged: m.doc, conflicts: m.conflicts, remote: rem.record, remoteSha: null };
      const message = 'Bin Ctrl: labels moved to the hardware record';
      const w = await gh.writeRecord(m.doc, null, message);
      if (w.stale) continue;
      if (w.error) return { status: 'error', error: w.error };
      const rd = await gh.read(README_PATH);
      if (!rd.error && (rd.missing || !rd.text.includes(RECORD_PATH))) await gh.write(README_PATH, readme(repo), rd.sha || null, 'Bin Ctrl: README for the hardware record');
      return { status: 'synced', record: m.doc, base: m.doc, sha: w.sha, message, wrote: true };
    }
    if (rem.sha === sha && base) {
      if (same(local, base)) return { status: 'synced', record: local, base, sha, wrote: false };
      if (!diffDocs(base, local).total) return { status: 'synced', record: local, base: local, sha, wrote: false }; // only fields saved before they existed
      const message = commitMessage(base, local);
      const w = await gh.writeRecord(local, sha, message);
      if (w.stale) continue;
      if (w.error) return { status: 'error', error: w.error };
      return { status: 'synced', record: local, base: local, sha: w.sha, message, wrote: true };
    }
    const m = mergeDocs(base, local, rem.record);
    if (m.conflicts.length) return { status: 'conflict', merged: m.doc, conflicts: m.conflicts, remote: rem.record, remoteSha: rem.sha };
    if (same(m.doc, rem.record)) return { status: 'synced', record: m.doc, base: rem.record, sha: rem.sha, wrote: false };
    const message = commitMessage(rem.record, m.doc);
    const w = await gh.writeRecord(m.doc, rem.sha, message);
    if (w.stale) { base = rem.record; local = m.doc; sha = rem.sha; continue; }
    if (w.error) return { status: 'error', error: w.error };
    return { status: 'synced', record: m.doc, base: m.doc, sha: w.sha, message, wrote: true };
  }
  return { status: 'error', error: { kind: 'busy', text: 'GitHub kept changing while this synced. Try Sync now in a minute.' } };
}

// The uses log (BN-R118): rows from both sides, each once. Writes only when this device has rows GitHub lacks.
export async function syncUses({ gh, local, readOnly = false }) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const rem = await gh.readUses();
    if (rem.error) return { status: 'error', error: rem.error };
    const ids = new Set(rem.uses.map((u) => u.id));
    const mine = (local || []).filter((u) => !ids.has(u.id));
    if (readOnly || !mine.length) return { status: 'synced', uses: mergeUses(local, rem.uses), wrote: false };
    const merged = mergeUses(local, rem.uses);
    const message = `Bin Ctrl: ${mine.length} stock ${mine.length === 1 ? 'change' : 'changes'} logged`;
    const w = await gh.writeUses(merged, rem.sha, message);
    if (w.stale) continue;
    if (w.error) return { status: 'error', error: w.error };
    return { status: 'synced', uses: merged.map((u) => ({ ...u, pending: false })), wrote: true, message };
  }
  return { status: 'error', error: { kind: 'busy', text: 'GitHub kept changing while this synced. Try Sync now in a minute.' } };
}
