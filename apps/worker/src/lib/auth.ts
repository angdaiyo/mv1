const PASSWORD_HASH_ALGORITHM = "pbkdf2-sha256";
const PASSWORD_HASH_ITERATIONS = 100000;
const ADMIN_TOKEN_VERSION = "v1";
const ADMIN_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface AdminTokenPayload {
  sub: number;
  iat: number;
  exp: number;
}

function encodeUtf8(value: string): Uint8Array {
  return new TextEncoder().encode(value);
}

function toBufferSource(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let index = 0; index < bytes.length; index += 1) {
    binary += String.fromCharCode(bytes[index]);
  }

  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  return bytes;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  return bytesToBase64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlToBytes(value: string): Uint8Array {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/");
  const padding = (4 - (padded.length % 4)) % 4;
  return base64ToBytes(`${padded}${"=".repeat(padding)}`);
}

async function sha256(value: string): Promise<Uint8Array> {
  const hash = await crypto.subtle.digest("SHA-256", toBufferSource(encodeUtf8(value)));
  return new Uint8Array(hash);
}

async function derivePasswordHash(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    toBufferSource(encodeUtf8(password)),
    "PBKDF2",
    false,
    ["deriveBits"],
  );

  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: toBufferSource(salt),
      iterations,
      hash: "SHA-256",
    },
    keyMaterial,
    256,
  );

  return new Uint8Array(bits);
}

function equalBytes(left: Uint8Array, right: Uint8Array): boolean {
  if (left.length !== right.length) {
    return false;
  }

  let diff = 0;
  for (let index = 0; index < left.length; index += 1) {
    diff |= left[index] ^ right[index];
  }

  return diff === 0;
}

function parsePasswordHash(value: string): { iterations: number; salt: Uint8Array; hash: Uint8Array } | null {
  const parts = value.split("$");
  if (parts.length !== 4 || parts[0] !== PASSWORD_HASH_ALGORITHM) {
    return null;
  }

  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations <= 0) {
    return null;
  }

  try {
    return {
      iterations,
      salt: base64UrlToBytes(parts[2]),
      hash: base64UrlToBytes(parts[3]),
    };
  } catch {
    return null;
  }
}

function parseLegacySha256(value: string): Uint8Array | null {
  if (!/^[a-f0-9]{64}$/i.test(value)) {
    return null;
  }

  const bytes = new Uint8Array(32);
  for (let index = 0; index < 32; index += 1) {
    bytes[index] = Number.parseInt(value.slice(index * 2, index * 2 + 2), 16);
  }

  return bytes;
}

async function signAdminToken(secret: string, payload: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    "raw",
    toBufferSource(encodeUtf8(secret)),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    toBufferSource(encodeUtf8(`${ADMIN_TOKEN_VERSION}.${payload}`)),
  );
  return new Uint8Array(signature);
}

export async function hashPassword(value: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derivePasswordHash(value, salt, PASSWORD_HASH_ITERATIONS);
  return [
    PASSWORD_HASH_ALGORITHM,
    PASSWORD_HASH_ITERATIONS,
    bytesToBase64Url(salt),
    bytesToBase64Url(hash),
  ].join("$");
}

export async function verifyPassword(value: string, hash: string): Promise<boolean> {
  const parsed = parsePasswordHash(hash);
  if (parsed) {
    const candidate = await derivePasswordHash(value, parsed.salt, parsed.iterations);
    return equalBytes(candidate, parsed.hash);
  }

  const legacyHash = parseLegacySha256(hash);
  if (!legacyHash) {
    return false;
  }

  return equalBytes(await sha256(value), legacyHash);
}

export async function createAdminToken(userId: number, secret: string, now = Date.now()): Promise<string> {
  const payload: AdminTokenPayload = {
    sub: userId,
    iat: Math.floor(now / 1000),
    exp: Math.floor((now + ADMIN_TOKEN_TTL_MS) / 1000),
  };
  const encodedPayload = bytesToBase64Url(encodeUtf8(JSON.stringify(payload)));
  const signature = await signAdminToken(secret, encodedPayload);

  return `${ADMIN_TOKEN_VERSION}.${encodedPayload}.${bytesToBase64Url(signature)}`;
}

export async function verifyAdminToken(token: string, secret: string): Promise<AdminTokenPayload | null> {
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== ADMIN_TOKEN_VERSION) {
    return null;
  }

  const [version, encodedPayload, encodedSignature] = parts;
  if (version !== ADMIN_TOKEN_VERSION) {
    return null;
  }

  let payload: AdminTokenPayload;
  try {
    payload = JSON.parse(new TextDecoder().decode(base64UrlToBytes(encodedPayload))) as AdminTokenPayload;
  } catch {
    return null;
  }

  if (
    typeof payload !== "object" ||
    payload === null ||
    !Number.isInteger(payload.sub) ||
    !Number.isInteger(payload.iat) ||
    !Number.isInteger(payload.exp)
  ) {
    return null;
  }

  const expectedSignature = await signAdminToken(secret, encodedPayload);
  let actualSignature: Uint8Array;
  try {
    actualSignature = base64UrlToBytes(encodedSignature);
  } catch {
    return null;
  }

  if (!equalBytes(expectedSignature, actualSignature)) {
    return null;
  }

  if (Math.floor(Date.now() / 1000) >= payload.exp) {
    return null;
  }

  return payload;
}
