// Checking a custody record, in a browser or on a server. A desk signs the record when it
// hands an item on, and publishes its key at /.well-known/olpk-desk.json on its own site.

/**
 * Key order must not change a signature, so both ends work on the same sorted form.
 * @param {unknown} value
 * @returns {string}
 */
export function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : 1));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

/**
 * @param {{ signature: string, key_id: string }} record
 * @param {{ key_id: string, x: string }[]} keys
 * @returns {Promise<boolean>}
 */
export async function verifyRecord(record, keys) {
  const { signature, ...unsigned } = record;
  const known = keys.find((key) => key.key_id === record.key_id);
  if (!known) return false;
  try {
    const key = await crypto.subtle.importKey("jwk", { kty: "OKP", crv: "Ed25519", x: known.x }, "Ed25519", false, ["verify"]);
    const signed = Uint8Array.from(atob(signature), (c) => c.charCodeAt(0));
    return await crypto.subtle.verify("Ed25519", key, signed, new TextEncoder().encode(canonical(unsigned)));
  } catch {
    return false;
  }
}
