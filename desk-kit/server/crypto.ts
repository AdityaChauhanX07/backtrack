import { Refusal } from "./types.ts";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

// 32 symbols, so a masked random byte picks one without bias.
const REF_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

export function toBase64(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes));
}

export function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
}

const toBase64Url = (bytes: Uint8Array) =>
  toBase64(bytes).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");

const fromBase64Url = (text: string) =>
  fromBase64(text.replaceAll("-", "+").replaceAll("_", "/"));

export function randomRef(length = 10): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (b) => REF_ALPHABET[b & 31]).join("");
}

export async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

// One deployment secret feeds separate keys for data at rest and for MACs.
export class Vault {
  #seal: CryptoKey;
  #mac: CryptoKey;

  private constructor(seal: CryptoKey, mac: CryptoKey) {
    this.#seal = seal;
    this.#mac = mac;
  }

  static async open(secret: string): Promise<Vault> {
    if (!secret || secret.length < 32) {
      throw new Error("DESK_SECRET must be at least 32 characters.");
    }
    const root = await crypto.subtle.importKey("raw", encoder.encode(secret), "HKDF", false, ["deriveKey"]);
    const derive = (info: string, algorithm: { name: string; length: number; hash?: string }, uses: string[]) =>
      crypto.subtle.deriveKey(
        { name: "HKDF", hash: "SHA-256", salt: new Uint8Array(32), info: encoder.encode(info) },
        root,
        algorithm,
        false,
        uses,
      );
    return new Vault(
      await derive("olpk data", { name: "AES-GCM", length: 256 }, ["encrypt", "decrypt"]),
      await derive("olpk mac", { name: "HMAC", hash: "SHA-256", length: 256 }, ["sign", "verify"]),
    );
  }

  // `owner` is the row's reference. Binding it stops ciphertext being moved between rows.
  async seal(value: unknown, owner: string): Promise<string> {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const sealed = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv, additionalData: encoder.encode(owner) },
      this.#seal,
      encoder.encode(JSON.stringify(value)),
    );
    const out = new Uint8Array(iv.length + sealed.byteLength);
    out.set(iv);
    out.set(new Uint8Array(sealed), iv.length);
    return toBase64(out);
  }

  async unseal<T>(sealed: string, owner: string): Promise<T> {
    const bytes = fromBase64(sealed);
    const opened = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: bytes.slice(0, 12), additionalData: encoder.encode(owner) },
      this.#seal,
      bytes.slice(12),
    );
    return JSON.parse(decoder.decode(opened));
  }

  async mac(text: string): Promise<string> {
    return toBase64Url(new Uint8Array(await crypto.subtle.sign("HMAC", this.#mac, encoder.encode(text))));
  }

  async issueToken(payload: object): Promise<string> {
    const body = toBase64Url(encoder.encode(JSON.stringify(payload)));
    return `${body}.${await this.mac(body)}`;
  }

  async readToken<T extends { exp: number }>(token: string): Promise<T | null> {
    const [body, mac] = token.split(".");
    if (!body || !mac) return null;
    let genuine = false;
    try {
      genuine = await crypto.subtle.verify("HMAC", this.#mac, fromBase64Url(mac), encoder.encode(body));
    } catch {
      return null;
    }
    if (!genuine) return null;
    const payload: T = JSON.parse(decoder.decode(fromBase64Url(body)));
    return payload.exp > Date.now() ? payload : null;
  }
}

// Key order must not change a signature, so both ends sign the same sorted form.
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : 1));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

export interface PublicKey {
  key_id: string;
  alg: "Ed25519";
  x: string;
}

function signingJwk(signingKey: string): JsonWebKey & { x: string; kid: string } {
  const jwk = JSON.parse(signingKey);
  if (jwk.kty !== "OKP" || jwk.crv !== "Ed25519" || !jwk.kid) {
    throw new Error("SIGNING_KEY must be an Ed25519 private JWK with a kid.");
  }
  return jwk;
}

export function publicKeyOf(signingKey: string): PublicKey {
  const { kid, x } = signingJwk(signingKey);
  return { key_id: kid, alg: "Ed25519", x };
}

export async function signRecord<T extends object>(record: T, signingKey: string) {
  const { kty, crv, d, x, kid } = signingJwk(signingKey);
  const key = await crypto.subtle.importKey("jwk", { kty, crv, d, x }, "Ed25519", false, ["sign"]);
  const unsigned = { ...record, alg: "Ed25519" as const, key_id: kid };
  const signature = await crypto.subtle.sign("Ed25519", key, encoder.encode(canonical(unsigned)));
  return { ...unsigned, signature: toBase64(new Uint8Array(signature)) };
}

export async function verifyRecord(
  record: { signature: string; key_id: string },
  keys: PublicKey[],
): Promise<boolean> {
  const { signature, ...unsigned } = record;
  const known = keys.find((key) => key.key_id === record.key_id);
  if (!known) return false;
  try {
    const key = await crypto.subtle.importKey(
      "jwk",
      { kty: "OKP", crv: "Ed25519", x: known.x },
      "Ed25519",
      false,
      ["verify"],
    );
    return await crypto.subtle.verify("Ed25519", key, fromBase64(signature), encoder.encode(canonical(unsigned)));
  } catch {
    return false;
  }
}

export function sameText(a: string, b: string): boolean {
  const left = encoder.encode(a);
  const right = encoder.encode(b);
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i++) diff |= left[i] ^ right[i];
  return diff === 0;
}

export function requireRef(value: unknown, field: string): string {
  if (typeof value !== "string" || !/^[a-z]{2,4}-[0-9A-Z-]{10,20}$/i.test(value)) {
    throw new Refusal(400, "That reference isn't in the right form.", field);
  }
  return value;
}
