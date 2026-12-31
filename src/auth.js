export const API_BASE = `http://${window.location.hostname}:8004/api`;
export const AUTH_STORAGE_KEY = "pdf_extract_auth";

export function loadAuth() {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.token || !parsed.expires_at) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveAuth(data) {
  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(data));
}

export function clearAuth() {
  localStorage.removeItem(AUTH_STORAGE_KEY);
}

export function getRemainingMs(expiresAt) {
  const ts = new Date(expiresAt).getTime();
  if (Number.isNaN(ts)) return 0;
  return Math.max(0, ts - Date.now());
}

export function isExpired(expiresAt) {
  return getRemainingMs(expiresAt) <= 0;
}
