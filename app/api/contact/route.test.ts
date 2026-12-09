import { describe, it, expect, vi, beforeEach } from "vitest";
import type { NextRequest } from "next/server";

const envoyes: Array<Record<string, string>> = [];
let reponseResend: { data: unknown; error: { name: string; message: string } | null } = {
  data: { id: "1" },
  error: null,
};

vi.mock("resend", () => ({
  Resend: class {
    emails = {
      send: async (p: Record<string, string>) => {
        envoyes.push(p);
        return reponseResend;
      },
    };
  },
}));

import { POST } from "./route";

const valide = {
  prenom: "Jean",
  nom: "Dupont",
  email: "jean@exemple.fr",
  telephone: "06 12 34 56 78",
  ville: "Fourmies",
  service: "site-vitrine",
  message: "Bonjour, je voudrais un site pour mon entreprise.",
  website: "",
  delaiMs: 10_000,
};

function requete(corps: unknown, brut?: string): NextRequest {
  return new Request("http://localhost/api/contact", {
    method: "POST",
    body: brut ?? JSON.stringify(corps),
  }) as unknown as NextRequest;
}

beforeEach(() => {
  envoyes.length = 0;
  reponseResend = { data: { id: "1" }, error: null };
  process.env.RESEND_API_KEY = "re_test";
  process.env.CONTACT_EMAIL = "boite@exemple.fr";
});

describe("POST /api/contact", () => {
  it("envoie un message valide", async () => {
    const r = await POST(requete(valide));
    expect(r.status).toBe(200);
    expect(envoyes).toHaveLength(1);
    expect(envoyes[0].replyTo).toBe("jean@exemple.fr");
  });

  it("échappe le HTML de chaque champ dans l'e-mail", async () => {
    await POST(
      requete({
        ...valide,
        prenom: "<b>Jean</b>",
        ville: "<img src=x>",
        message: '<a href="https://faux.example">Payer ici</a> merci',
      }),
    );
    const html = envoyes[0].html;
    expect(html).not.toMatch(/<a href="https:\/\/faux|<b>Jean|<img src=x>/);
    expect(html).toContain("&lt;a href=&quot;https://faux.example&quot;&gt;");
  });

  it("refuse un service hors de la liste au lieu de le recopier", async () => {
    const r = await POST(requete({ ...valide, service: "<script>x</script>" }));
    expect(r.status).toBe(400);
    expect(envoyes).toHaveLength(0);
  });

  it("refuse un retour à la ligne dans le prénom, qui finirait dans le sujet", async () => {
    const r = await POST(requete({ ...valide, prenom: "Jean\nBcc: x" }));
    expect(r.status).toBe(400);
  });

  it("refuse un guillemet dans l'e-mail, qui casserait le lien mailto", async () => {
    const r = await POST(requete({ ...valide, email: 'a"onmouseover="x@exemple.fr' }));
    expect(r.status).toBe(400);
  });

  it("accepte un numéro écrit avec l'indicatif et des parenthèses", async () => {
    const r = await POST(requete({ ...valide, telephone: "+33 (0) 6 12 34 56 78" }));
    expect(r.status).toBe(200);
    expect(envoyes).toHaveLength(1);
  });

  it("refuse un retour à la ligne dans le téléphone, qui ajouterait de fausses lignes", async () => {
    const r = await POST(requete({ ...valide, telephone: "06 12\n34 56 78" }));
    expect(r.status).toBe(400);
  });

  it("refuse un séparateur de ligne Unicode dans le prénom", async () => {
    const r = await POST(requete({ ...valide, prenom: "Jean\u2028Bcc" }));
    expect(r.status).toBe(400);
  });

  it("refuse un caractère bidi qui réordonnerait le message", async () => {
    const r = await POST(requete({ ...valide, message: "Bonjour \u202Eetnevne ed tnaruaj" }));
    expect(r.status).toBe(400);
  });

  it("refuse un champ inconnu", async () => {
    const r = await POST(requete({ ...valide, extra: "1" }));
    expect(r.status).toBe(400);
  });

  it("pot de miel rempli : même réponse qu'un succès, rien n'est envoyé", async () => {
    const r = await POST(requete({ ...valide, website: "https://spam.example" }));
    expect(r.status).toBe(200);
    expect(envoyes).toHaveLength(0);
  });

  it("formulaire rempli en moins de 3 s ou sans durée : rien n'est envoyé", async () => {
    expect((await POST(requete({ ...valide, delaiMs: 1_200 }))).status).toBe(200);
    const { delaiMs: _ignore, ...sansDuree } = valide;
    expect((await POST(requete(sansDuree))).status).toBe(200);
    expect(envoyes).toHaveLength(0);
  });

  it("la durée vient du navigateur seul : une horloge en avance ne fait rien perdre", async () => {
    // Le serveur ne compare jamais une heure du navigateur à la sienne.
    vi.useFakeTimers({ now: new Date("2026-12-09T10:00:00Z") });
    const r = await POST(requete({ ...valide, delaiMs: 60_000 }));
    vi.useRealTimers();
    expect(r.status).toBe(200);
    expect(envoyes).toHaveLength(1);
  });

  it("refuse une durée négative ou non entière", async () => {
    expect((await POST(requete({ ...valide, delaiMs: -5 }))).status).toBe(400);
    expect((await POST(requete({ ...valide, delaiMs: "10000" }))).status).toBe(400);
  });

  it("refuse l'ancien champ startedAt, qui comparait deux horloges", async () => {
    expect((await POST(requete({ ...valide, startedAt: Date.now() - 10_000 }))).status).toBe(400);
  });

  it("répond 400 sur un JSON invalide", async () => {
    const r = await POST(requete(null, "{pas du json"));
    expect(r.status).toBe(400);
  });

  it("répond 413 sur un corps trop long", async () => {
    const r = await POST(requete({ ...valide, message: "a".repeat(20_000) }));
    expect(r.status).toBe(413);
  });

  it("répond 503 sans clé Resend ni boîte de réception, sans rien envoyer", async () => {
    delete process.env.RESEND_API_KEY;
    expect((await POST(requete(valide))).status).toBe(503);
    process.env.RESEND_API_KEY = "re_test";
    delete process.env.CONTACT_EMAIL;
    expect((await POST(requete(valide))).status).toBe(503);
    expect(envoyes).toHaveLength(0);
  });

  it("répond 502 si Resend refuse, sans donnée personnelle dans le journal", async () => {
    reponseResend = { data: null, error: { name: "validation_error", message: "jean@exemple.fr refusé" } };
    const journal = vi.spyOn(console, "error").mockImplementation(() => {});
    const r = await POST(requete(valide));
    expect(r.status).toBe(502);
    expect(JSON.stringify(journal.mock.calls)).not.toMatch(/jean|dupont/i);
    journal.mockRestore();
  });
});
