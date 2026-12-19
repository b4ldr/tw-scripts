// Small versioned JSON wrapper around a Web Storage object (usually localStorage).
// Keys are namespaced so scripts cannot collide, and unreadable records are treated as missing.
export function createJsonStore(storage, namespace, { version = 1 } = {}) {
  if (typeof namespace !== 'string' || !/^[a-z0-9:_-]+$/i.test(namespace)) throw new Error('A valid storage namespace is required.');
  const prefix = `${namespace}:v${version}:`;
  return {
    prefix,
    get(key, fallback = null) {
      try {
        const content = storage?.getItem(prefix + key);
        return content === null || content === undefined ? fallback : JSON.parse(content);
      } catch {
        return fallback;
      }
    },
    set(key, value) {
      try {
        storage.setItem(prefix + key, JSON.stringify(value));
        return true;
      } catch {
        return false;
      }
    },
    remove(key) {
      try {
        storage.removeItem(prefix + key);
        return true;
      } catch {
        return false;
      }
    },
    keys() {
      const keys = [];
      try {
        for (let index = 0; index < storage.length; index += 1) {
          const key = storage.key(index);
          if (key?.startsWith(prefix)) keys.push(key.slice(prefix.length));
        }
      } catch {
        return [];
      }
      return keys;
    },
  };
}
