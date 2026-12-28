import { readGames } from "./chess-review.js";

// Each pending game has its own key so two tabs can't overwrite each other's games.
export function practiceStore(login, key) {
  const prefix = key + ":pending:";
  const pending = new Map();
  let uploading;
  function queue(record) {
    pending.set(record.id, record);
    try {
      localStorage.setItem(prefix + record.id, JSON.stringify(record));
    } catch {}
  }
  for (const name of Object.keys(localStorage)) {
    if (!name.startsWith(prefix)) continue;
    try {
      const record = JSON.parse(localStorage.getItem(name));
      if (record?.id && name === prefix + record.id)
        pending.set(record.id, record);
    } catch {}
  }
  // Older builds stored only the ten latest games. Ranked results come from SQLite.
  if (!localStorage.getItem(key + ":migrated")) {
    const legacy = readGames(key).filter(
      (g) => g.level && /^practice-\d+$/.test(g.id),
    );
    for (const game of legacy)
      if (!pending.has(game.id)) queue({ ...game, revision: 1 });
  }
  async function drain() {
    for (const record of pending.values()) {
      try {
        const response = await fetch("/api/chess", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: AbortSignal.timeout(10000),
          keepalive: true,
          body: JSON.stringify({ ...login, action: "savePractice", record }),
        });
        if (response.status === 422) continue;
        if (!response.ok || !(await response.json()).saved) break;
        if (pending.get(record.id) !== record) {
          // Another move landed while the snapshot was in transit. Requeue the newest one.
          const latest = pending.get(record.id);
          pending.delete(record.id);
          pending.set(record.id, latest);
          continue;
        }
        pending.delete(record.id);
        const name = prefix + record.id;
        if (
          JSON.parse(localStorage.getItem(name))?.revision === record.revision
        )
          localStorage.removeItem(name);
      } catch {
        break;
      }
    }
    if (!pending.size && localStorage.getItem(key)) {
      try {
        localStorage.setItem(key + ":migrated", "1");
      } catch {}
    }
  }
  function sync() {
    if (!pending.size) return Promise.resolve();
    return (uploading ??= drain().finally(() => {
      uploading = null;
    }));
  }
  return {
    save(record) {
      queue(record);
      sync();
    },
    sync,
    pending: () => [...pending.values()].sort((a, b) => b.date - a.date),
  };
}
