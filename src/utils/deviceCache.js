const CACHE_PREFIX = "gbt_emp_cache_v1:";

export function getCached(key, maxAgeMs = 120000) {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    if (maxAgeMs > 0 && Date.now() - (parsed.ts || 0) > maxAgeMs) {
      return null;
    }
    return parsed.data;
  } catch {
    return null;
  }
}

export function setCached(key, data) {
  try {
    localStorage.setItem(
      CACHE_PREFIX + key,
      JSON.stringify({ ts: Date.now(), data })
    );
  } catch {
    // Prune old cache keys if storage quota is tight
    try {
      const keys = Object.keys(localStorage).filter((k) => k.startsWith(CACHE_PREFIX));
      keys.slice(0, Math.ceil(keys.length / 2)).forEach((k) => localStorage.removeItem(k));
      localStorage.setItem(
        CACHE_PREFIX + key,
        JSON.stringify({ ts: Date.now(), data })
      );
    } catch {
      // ignore
    }
  }
}

export function invalidateCache(key) {
  try {
    localStorage.removeItem(CACHE_PREFIX + key);
  } catch {
    // ignore
  }
}

export function clearAllEmployeeCache() {
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith(CACHE_PREFIX))
      .forEach((k) => localStorage.removeItem(k));
  } catch {
    // ignore
  }
}
