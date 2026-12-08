type RateLimitRecord = {
  count: number;
  resetAt: number;
};

type RateLimitResult = {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterMs: number;
};

declare global {
  var _requestRateLimits: Map<string, RateLimitRecord> | undefined;
}

const rateLimitStore = global._requestRateLimits ?? new Map<string, RateLimitRecord>();
if (!global._requestRateLimits) global._requestRateLimits = rateLimitStore;

/**
 * Keys are per IP and per login name, so without pruning the store grows with
 * every visitor for as long as the process runs. Expired records are dropped
 * once the store passes SWEEP_AT; if a flood from many addresses keeps it above
 * MAX_KEYS even then, the oldest records go - forgetting a stranger's counter
 * is better than running out of memory.
 */
const SWEEP_AT = 5_000;
const MAX_KEYS = 50_000;

export function pruneExpiredEntries<T extends { resetAt: number }>(store: Map<string, T>, now = Date.now(), sweepAt = SWEEP_AT, maxKeys = MAX_KEYS) {
  if (store.size < sweepAt) return;
  store.forEach((record, key) => {
    if (record.resetAt <= now) store.delete(key);
  });
  if (store.size <= maxKeys) return;
  // Maps iterate in insertion order, so this drops the longest-held keys first.
  for (const key of store.keys()) {
    if (store.size <= maxKeys) break;
    store.delete(key);
  }
}

function normalizeIp(value: string) {
  return String(value || "").trim() || "unknown";
}

function readHeader(headers: Headers | { get?(name: string): string | null | undefined; [key: string]: unknown }, name: string) {
  if (typeof (headers as Headers)?.get === "function") return (headers as Headers).get(name) || "";
  const direct = (headers as Record<string, unknown>)[name];
  const lower = (headers as Record<string, unknown>)[name.toLowerCase()];
  return String(direct || lower || "");
}

/**
 * Cloudflare's published edge ranges (cloudflare.com/ips-v4 and ips-v6, read
 * 2026-12-08). The same list is in Traefik's forwardedHeaders.trustedIPs in
 * /root/docker-compose.yml on the VPS; change both together.
 */
const CLOUDFLARE_RANGES = [
  "173.245.48.0/20", "103.21.244.0/22", "103.22.200.0/22", "103.31.4.0/22",
  "141.101.64.0/18", "108.162.192.0/18", "190.93.240.0/20", "188.114.96.0/20",
  "197.234.240.0/22", "198.41.128.0/17", "162.158.0.0/15", "104.16.0.0/13",
  "104.24.0.0/14", "172.64.0.0/13", "131.0.72.0/22",
  "2400:cb00::/32", "2606:4700::/32", "2803:f800::/32", "2405:b500::/32",
  "2405:8100::/32", "2a06:98c0::/29", "2c0f:f248::/32",
];

function ipToBigInt(ip: string): { value: bigint; bits: 32 | 128 } | null {
  const v4 = ip.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const parts = v4.slice(1).map(Number);
    if (parts.some((part) => part > 255)) return null;
    return { value: parts.reduce((acc, part) => (acc << BigInt(8)) + BigInt(part), BigInt(0)), bits: 32 };
  }
  if (!ip.includes(":")) return null;
  const [head, tail = ""] = ip.split("::");
  if (ip.split("::").length > 2) return null;
  const headParts = head ? head.split(":") : [];
  const tailParts = tail ? tail.split(":") : [];
  const missing = 8 - headParts.length - tailParts.length;
  if (missing < 0 || (!ip.includes("::") && missing !== 0)) return null;
  const groups = [...headParts, ...Array(missing).fill("0"), ...tailParts];
  if (groups.some((group) => !/^[0-9a-f]{1,4}$/i.test(group))) return null;
  return { value: groups.reduce((acc, group) => (acc << BigInt(16)) + BigInt(parseInt(group, 16)), BigInt(0)), bits: 128 };
}

const cloudflareNetworks = CLOUDFLARE_RANGES.map((range) => {
  const [base, prefix] = range.split("/");
  const parsed = ipToBigInt(base)!;
  const shift = BigInt(parsed.bits - Number(prefix));
  return { bits: parsed.bits, shift, network: parsed.value >> shift };
});

export function isCloudflareIp(ip: string) {
  const parsed = ipToBigInt(ip.trim());
  if (!parsed) return false;
  return cloudflareNetworks.some((net) => net.bits === parsed.bits && parsed.value >> net.shift === net.network);
}

/**
 * The visitor's address. Traefik drops X-Forwarded-For from anyone but
 * Cloudflare, and Cloudflare appends the address that reached it to whatever
 * the browser sent. So the list is trustworthy only from the right: walk in
 * from the right past Cloudflare's own edges and take the first other address.
 * The leftmost entry is whatever the browser claimed - taking it let anyone
 * pick their own address and step around the login rate limit.
 */
export function getClientIp(headers: Headers | { get?(name: string): string | null | undefined; [key: string]: unknown }) {
  const chain = readHeader(headers, "x-forwarded-for").split(",").map((entry) => entry.trim()).filter(Boolean);
  for (let i = chain.length - 1; i >= 0; i -= 1) {
    if (!isCloudflareIp(chain[i])) return normalizeIp(chain[i]);
  }
  const realIp = readHeader(headers, "x-real-ip").trim();
  const cfConnectingIp = readHeader(headers, "cf-connecting-ip").trim();
  return normalizeIp(realIp || cfConnectingIp || chain[0] || "");
}

export function consumeRateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  const normalizedKey = String(key || "").trim();
  const existing = rateLimitStore.get(normalizedKey);
  if (!existing || existing.resetAt <= now) {
    pruneExpiredEntries(rateLimitStore, now);
    rateLimitStore.set(normalizedKey, { count: 1, resetAt: now + windowMs });
    return { allowed: true, limit, remaining: Math.max(0, limit - 1), retryAfterMs: windowMs };
  }
  if (existing.count >= limit) {
    return { allowed: false, limit, remaining: 0, retryAfterMs: Math.max(0, existing.resetAt - now) };
  }
  existing.count += 1;
  rateLimitStore.set(normalizedKey, existing);
  return {
    allowed: true,
    limit,
    remaining: Math.max(0, limit - existing.count),
    retryAfterMs: Math.max(0, existing.resetAt - now),
  };
}

/** Give back one attempt, for limits that should only count failures. */
export function releaseRateLimit(key: string) {
  const existing = rateLimitStore.get(String(key || "").trim());
  if (existing && existing.count > 0) existing.count -= 1;
}

export function jsonRateLimitHeaders(result: RateLimitResult) {
  return {
    "Retry-After": String(Math.max(1, Math.ceil(result.retryAfterMs / 1000))),
    "X-RateLimit-Limit": String(result.limit),
    "X-RateLimit-Remaining": String(result.remaining),
  };
}
