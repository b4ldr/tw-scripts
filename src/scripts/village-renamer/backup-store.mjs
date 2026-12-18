const prefix = 'village-renamer:backup:v1:';

export function createBackupStore(storage, world, { createId = () => globalThis.crypto.randomUUID(), now = () => new Date().toISOString() } = {}) {
  return {
    save(villages, name = '') {
      if (!Array.isArray(villages) || villages.length === 0) throw new Error('There are no villages to back up.');
      if (typeof name !== 'string') throw new Error('Backup name must be text.');
      try {
        const key = prefix + createId();
        if (storage.getItem(key) !== null) throw new Error('Backup ID already exists.');
        const normalizedName = name.trim().slice(0, 60);
        const record = { version: 1, world, createdAt: now(), villages };
        if (normalizedName) record.name = normalizedName;
        const content = JSON.stringify(record);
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
      if (record?.version !== 1 || record.world !== world || !Array.isArray(record.villages) || (record.name !== undefined && typeof record.name !== 'string')) return null;
      return { key, ...record };
    },
    list() {
      const backups = [];
      for (let index = 0; index < storage.length; index += 1) {
        const key = storage.key(index);
        if (!key?.startsWith(prefix)) continue;
        try {
          const record = JSON.parse(storage.getItem(key));
          if (record?.version === 1 && record.world === world && typeof record.createdAt === 'string' && Array.isArray(record.villages) && (record.name === undefined || typeof record.name === 'string')) {
            backups.push({ key, ...record });
          }
        } catch {
          continue;
        }
      }
      return backups.sort((first, second) => second.createdAt.localeCompare(first.createdAt));
    },
    delete(key) {
      try {
        if (!this.get(key)) return false;
      } catch {
        return false;
      }
      try {
        storage.removeItem(key);
        if (storage.getItem(key) !== null) throw new Error('Backup deletion could not be verified.');
        return true;
      } catch {
        throw new Error('Could not delete the backup from local storage.');
      }
    },
  };
}
