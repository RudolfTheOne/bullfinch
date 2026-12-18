// localStorage can be unavailable (private windows, some web views): preferences are then per session.
const memory = new Map();

export function getPref(key) {
  try { return localStorage.getItem('bullfinch.' + key); } catch { return memory.get(key) ?? null; }
}
export function setPref(key, value) {
  try { localStorage.setItem('bullfinch.' + key, value); } catch { memory.set(key, value); }
}
