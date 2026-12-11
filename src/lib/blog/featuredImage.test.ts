import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { blogPosts } from "@/lib/blog";

/** Width and height from a JPEG's SOF marker, without an image library. */
function jpegSize(file: string) {
  const bytes = readFileSync(file);
  expect(bytes[0] === 0xff && bytes[1] === 0xd8, `${file} is not a JPEG`).toBe(true);
  let offset = 2;
  while (offset < bytes.length) {
    const marker = bytes[offset + 1];
    const length = bytes.readUInt16BE(offset + 2);
    if (marker >= 0xc0 && marker <= 0xc3) return { height: bytes.readUInt16BE(offset + 5), width: bytes.readUInt16BE(offset + 7) };
    offset += 2 + length;
  }
  throw new Error(`${file}: no size marker`);
}

const isMatchPost = (slug: string) => slug === "fide-world-chess-championship-2026" || slug === "new-world-chess-champion-javokhir-sindarov" || /^world-chess-championship-2026-game-\d+$/.test(slug);

describe("featured images", () => {
  it("every World Championship game review and the match guide has a photo of the players", () => {
    for (const post of blogPosts.filter((p) => isMatchPost(p.slug))) {
      expect(post.featuredImage, `${post.slug} has no featured image`).toBeTruthy();
      expect(post.people?.map((person) => person.name), post.slug).toEqual(["Gukesh Dommaraju", "Javokhir Sindarov"]);
    }
  });

  for (const post of blogPosts.filter((p) => p.featuredImage)) {
    it(`${post.slug}: featured image is a real 1200x630 JPEG with alt text and a credit`, () => {
      const image = post.featuredImage!;
      expect(image.src).toBe(`/blog/${post.slug}/featured.jpg`);
      const file = path.join(process.cwd(), "public", image.src);
      expect(existsSync(file), `${file} is missing`).toBe(true);
      expect(jpegSize(file)).toEqual({ width: image.width, height: image.height });
      expect([image.width, image.height]).toEqual([1200, 630]);
      expect(image.alt.length).toBeGreaterThan(40);
      expect(image.credit).toMatch(/^Photo: /);
    });
  }
});
