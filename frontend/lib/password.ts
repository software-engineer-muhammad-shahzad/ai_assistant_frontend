/** A random temporary password (letters and numbers; no look-alike characters). */
export function generatePassword(length = 14): string {
  const letters = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
  const digits = "23456789";
  const all = letters + digits;
  const pick = (set: string) => {
    const n = new Uint32Array(1);
    // Rejection sampling keeps every character equally likely.
    const limit = 0x100000000 - (0x100000000 % set.length);
    do crypto.getRandomValues(n);
    while (n[0] >= limit);
    return set[n[0] % set.length];
  };
  const chars = [pick(letters), pick(digits)];
  while (chars.length < length) chars.push(pick(all));
  for (let i = chars.length - 1; i > 0; i--) {
    const n = new Uint32Array(1);
    crypto.getRandomValues(n);
    const j = n[0] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}
