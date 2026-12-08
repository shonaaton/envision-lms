import { describe, expect, it } from "vitest";

import { consumeRateLimit, getClientIp, isCloudflareIp, pruneExpiredEntries } from "./requestSecurity";

const fill = (count: number, resetAt: (i: number) => number) =>
  new Map(Array.from({ length: count }, (_, i) => [`k${i}`, { count: 1, resetAt: resetAt(i) }]));

describe("pruneExpiredEntries", () => {
  it("does nothing while the store is small", () => {
    const store = fill(10, () => 0);
    pruneExpiredEntries(store, 100, 50, 100);
    expect(store.size).toBe(10);
  });

  it("drops expired records once the store is large", () => {
    const store = fill(60, (i) => (i % 2 ? 50 : 500));
    pruneExpiredEntries(store, 100, 50, 100);
    expect(store.size).toBe(30);
    expect([...store.values()].every((record) => record.resetAt > 100)).toBe(true);
  });

  it("caps the store under a flood of live keys, dropping the oldest first", () => {
    const store = fill(150, () => 1_000);
    pruneExpiredEntries(store, 100, 50, 100);
    expect(store.size).toBe(100);
    expect(store.has("k0")).toBe(false);
    expect(store.has("k149")).toBe(true);
  });
});

describe("consumeRateLimit", () => {
  it("still counts and refuses as before", () => {
    const key = `test:${Math.random()}`;
    expect(consumeRateLimit(key, 2, 60_000).allowed).toBe(true);
    expect(consumeRateLimit(key, 2, 60_000).allowed).toBe(true);
    expect(consumeRateLimit(key, 2, 60_000).allowed).toBe(false);
  });
});

describe("getClientIp behind Cloudflare", () => {
  const ip = (xff: string, extra: Record<string, string> = {}) => getClientIp(new Headers({ "x-forwarded-for": xff, ...extra }));

  it("takes the visitor Cloudflare reports, not what the browser claimed", () => {
    expect(ip("9.9.9.9, 115.96.105.209")).toBe("115.96.105.209");
    expect(ip("9.9.9.9, 115.96.105.209, 172.68.10.4")).toBe("115.96.105.209");
  });

  it("reads a direct request that Traefik already rewrote", () => {
    expect(ip("115.96.105.209")).toBe("115.96.105.209");
  });

  it("skips Cloudflare IPv6 edges and keeps an IPv6 visitor", () => {
    expect(ip("2001:db8::1, 2606:4700:10::ac43:1b5")).toBe("2001:db8::1");
  });

  it("recognises Cloudflare ranges only", () => {
    expect(isCloudflareIp("104.21.75.95")).toBe(true);
    expect(isCloudflareIp("172.67.219.97")).toBe(true);
    expect(isCloudflareIp("2a06:98c1:50::ac40:21d5")).toBe(true);
    expect(isCloudflareIp("72.60.200.3")).toBe(false);
    expect(isCloudflareIp("172.16.0.5")).toBe(false);
    expect(isCloudflareIp("not-an-ip")).toBe(false);
  });

  it("falls back to other headers when there is no chain", () => {
    expect(getClientIp(new Headers({ "cf-connecting-ip": "5.6.7.8" }))).toBe("5.6.7.8");
    expect(getClientIp(new Headers())).toBe("unknown");
    expect(getClientIp({ "x-forwarded-for": "9.9.9.9, 1.2.3.4" })).toBe("1.2.3.4");
  });
});
