import { describe, expect, it } from "vitest";
import { imageType, rateLimiter } from "./images";

describe("subida de diseños", () => {
  it("reconoce imágenes y rechaza lo demás", () => {
    expect(imageType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]))!.ext).toBe("png");
    expect(imageType(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))!.ext).toBe("jpg");
    expect(imageType(Buffer.from("<svg onload=alert(1)>"))).toBe(null);
    expect(imageType(Buffer.alloc(0))).toBe(null);
  });
  it("frena a quien sube demasiado", () => {
    const ok = rateLimiter(2, 1000);
    expect([ok("a", 0), ok("a", 1), ok("a", 2), ok("b", 2), ok("a", 1500)]).toEqual([true, true, false, true, true]);
  });
});
