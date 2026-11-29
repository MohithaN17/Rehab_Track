const API_BASE = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000/api";

export function getToken() {
  return localStorage.getItem("rt_token");
}

export function setSession(token, user) {
  localStorage.setItem("rt_token", token);
  localStorage.setItem("rt_user", JSON.stringify(user));
}

export function getSavedUser() {
  const raw = localStorage.getItem("rt_user");
  return raw ? JSON.parse(raw) : null;
}

export function clearSession() {
  localStorage.removeItem("rt_token");
  localStorage.removeItem("rt_user");
}

export async function apiRequest(path, options = {}) {
  const token = getToken();
  const headers = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Request failed" }));
    throw new Error(err.detail || "API Error");
  }
  return res.json();
}

export async function downloadPatientPdf(patientId, filename) {
  const token = getToken();
  const res = await fetch(`${API_BASE}/doctor/patients/${patientId}/export-pdf`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error("Failed to export PDF");
  const blob = await res.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  window.URL.revokeObjectURL(url);
}