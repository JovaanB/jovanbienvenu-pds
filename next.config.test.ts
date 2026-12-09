import { describe, it, expect } from "vitest";
import nextConfig from "./next.config";

describe("next.config", () => {
  it("n'annonce pas Next.js", () => {
    expect(nextConfig.poweredByHeader).toBe(false);
  });

  it("pose les en-têtes de sécurité sur toutes les pages", async () => {
    const regles = (await nextConfig.headers?.()) ?? [];
    const partout = regles.find((r) => r.source === "/:path*");
    const noms = (partout?.headers ?? []).map((h) => h.key);
    expect(noms).toEqual(
      expect.arrayContaining([
        "X-Content-Type-Options",
        "Referrer-Policy",
        "X-Frame-Options",
        "Permissions-Policy",
        "Content-Security-Policy",
      ]),
    );
  });
});
