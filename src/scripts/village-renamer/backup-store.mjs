const prefix = 'village-renamer:backup:v1:';

export function createBackupStore(storage, world, { createId = () => globalThis.crypto.randomUUID(), now = () => new Date().toISOString() } = {}) {
  return {
    save(villages) {
      if (!Array.isArray(villages) || villages.length === 0) throw new Error('There are no villages to back up.');
      try {
        const key = prefix + createId();
        if (storage.getItem(key) !== null) throw new Error('Backup ID already exists.');
        const content = JSON.stringify({ version: 1, world, createdAt: now(), villages });
        storage.setItem(key, content);
        if (storage.getItem(key) !== content) throw new Error('Backup verification failed.');
        return key;
      } catch {
        throw new Error('Could not save and verify the backup in local storage. No villages were renamed.');
      }
    },
    get(key) {
      if (typeof key !== 'string' || !key.startsWith(prefix)) return null;
      const content = storage.getItem(key);
      if (content === null) return null;
      const record = JSON.parse(content);
      if (record?.version !== 1 || record.world !== world || !Array.isArray(record.villages)) return null;
      return { key, ...record };
    },
    list() {
      const backups = [];
      for (let index = 0; index < storage.length; index += 1) {
        const key = storage.key(index);
        if (!key?.startsWith(prefix)) continue;
        try {
          const record = JSON.parse(storage.getItem(key));
          if (record?.version === 1 && record.world === world && typeof record.createdAt === 'string' && Array.isArray(record.villages)) {
            backups.push({ key, ...record });
          }
        } catch {
          continue;
        }
      }
      return backups.sort((first, second) => second.createdAt.localeCompare(first.createdAt));
    },
  };
}