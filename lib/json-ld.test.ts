import { describe, it, expect } from "vitest";
import { serialiserJsonLd } from "./json-ld";

describe("serialiserJsonLd", () => {
  it("ne laisse aucun < qui fermerait la balise script", () => {
    const sortie = serialiserJsonLd({ name: "</script><script>alert(1)</script>" });
    expect(sortie).not.toContain("<");
    expect(JSON.parse(sortie)).toEqual({ name: "</script><script>alert(1)</script>" });
  });

  it("garde un schéma ordinaire identique une fois relu", () => {
    const schema = [{ "@type": "LocalBusiness", name: "Jovan", url: "https://jovanbienvenu.com" }];
    expect(JSON.parse(serialiserJsonLd(schema))).toEqual(schema);
  });
});
