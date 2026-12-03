export function normalizeUsername(raw: string): string {
  return raw.trim().replace(/^@+/, "").toLowerCase();
}

export function isValidInstagramUsername(username: string): boolean {
  if (!/^[a-zA-Z0-9._]{1,30}$/.test(username)) {
    return false;
  }
  return !username.includes("..");
}

export function getInitials(username: string): string {
  const parts = username.split(/[._-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  const clean = username.replace(/[^a-zA-Z0-9]/g, "");
  return (clean.slice(0, 2) || "IG").toUpperCase();
}
