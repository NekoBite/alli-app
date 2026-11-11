/** Initials for the avatar: "Demo runner" → "DR", "alli@x.io" → "AL". */
export function initialsFor(user: { displayName: string | null; email: string | null } | undefined): string {
  const name = user?.displayName?.trim();
  if (name) {
    const parts = name.split(/\s+/);
    return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? parts[0]?.[1] ?? '')).toUpperCase();
  }
  return (user?.email ?? 'AL').slice(0, 2).toUpperCase();
}
