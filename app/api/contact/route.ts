import { NextRequest, NextResponse } from "next/server";
import { Resend } from "resend";
import { z } from "zod";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TAILLE_MAX = 10_000; // caractères du corps brut
const DELAI_MIN_MS = 3_000; // un humain met plus de 3 s à remplir le formulaire

const SERVICE_LABELS = {
  "site-vitrine": "Création de site internet",
  "seo-local": "Référencement local / Google My Business",
  "pack-complet": "Pack complet (site + SEO local)",
  autre: "Autre / Simple renseignement",
} as const;

type Service = keyof typeof SERVICE_LABELS;
const SERVICES = Object.keys(SERVICE_LABELS) as [Service, ...Service[]];

// Ligne seule : ni caractère de contrôle, ni séparateur de ligne Unicode, ni caractère invisible ou bidi.
const ligneSure = (v: string) => !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(v);
// Texte long : retours à la ligne et tabulations admis, aucun autre caractère de contrôle,
// aucun caractère bidi qui réordonnerait l'affichage.
const texteSur = (v: string) =>
  !/\p{Cc}/u.test(v.replace(/[\n\r\t]/g, "")) && !/[\u202A-\u202E\u2066-\u2069]/u.test(v);

const schema = z
  .object({
    prenom: z.string().trim().min(1).max(100).refine(ligneSure),
    nom: z.string().trim().min(1).max(100).refine(ligneSure),
    email: z.string().trim().max(200).email().refine(ligneSure),
    telephone: z.string().trim().min(1).max(30).regex(/^[0-9+(). -]+$/),
    ville: z.string().trim().max(100).refine(ligneSure).optional(),
    service: z.enum(SERVICES),
    message: z.string().trim().min(10).max(3000).refine(texteSur),
    website: z.string().max(500).default(""), // pot de miel, toujours vide chez un humain
    // Durée de remplissage mesurée par le navigateur seul (performance.now) :
    // jamais une heure du navigateur comparée à celle du serveur.
    delaiMs: z.number().int().nonnegative().optional(),
  })
  .strict();

type ContactPayload = z.infer<typeof schema>;

function echapper(texte: string): string {
  return texte
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildEmailHtml(payload: ContactPayload): string {
  const serviceLabel = SERVICE_LABELS[payload.service];
  const prenom = echapper(payload.prenom);
  const nom = echapper(payload.nom);
  const email = echapper(payload.email);
  const telephone = echapper(payload.telephone);
  const telLien = payload.telephone.replace(/[^0-9+]/g, "");
  const ville = payload.ville ? echapper(payload.ville) : "";
  const message = echapper(payload.message);
  const now = new Date().toLocaleString("fr-FR", {
    timeZone: "Europe/Paris",
    dateStyle: "full",
    timeStyle: "short",
  });

  return `<!DOCTYPE html>
<html lang="fr">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /></head>
<body style="margin:0;padding:0;background:#0a0a0a;font-family:system-ui,-apple-system,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#0a0a0a;padding:40px 20px;">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;">

        <!-- Header -->
        <tr><td style="background:#135bec;border-radius:12px 12px 0 0;padding:28px 32px;">
          <p style="margin:0;color:#fff;font-size:18px;font-weight:700;">Jovan - Développeur Web Avesnois</p>
          <p style="margin:4px 0 0;color:rgba(255,255,255,0.7);font-size:13px;">Nouveau message depuis le formulaire de contact</p>
        </td></tr>

        <!-- Body -->
        <tr><td style="background:#161b22;border:1px solid rgba(255,255,255,0.08);border-top:0;border-radius:0 0 12px 12px;padding:32px;">

          <!-- Service badge -->
          <div style="display:inline-block;background:rgba(19,91,236,0.15);border:1px solid rgba(19,91,236,0.3);border-radius:6px;padding:6px 14px;margin-bottom:24px;">
            <span style="color:#135bec;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;">${serviceLabel}</span>
          </div>

          <!-- Contact info -->
          <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:24px;">
            <tr>
              <td style="padding:10px 0;border-bottom:1px solid rgba(255,255,255,0.06);">
                <span style="color:#64748b;font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:0.05em;">Nom</span><br/>
                <span style="color:#e2e8f0;font-size:15px;margin-top:2px;display:block;">${prenom} ${nom}</span>
              </td>
            </tr>
            <tr>
              <td style="padding:10px 0;border-bottom:1px solid rgba(255,255,255,0.06);">
                <span style="color:#64748b;font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:0.05em;">Email</span><br/>
                <a href="mailto:${email}" style="color:#135bec;font-size:15px;margin-top:2px;display:block;text-decoration:none;">${email}</a>
              </td>
            </tr>
            <tr>
              <td style="padding:10px 0;border-bottom:1px solid rgba(255,255,255,0.06);">
                <span style="color:#64748b;font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:0.05em;">Téléphone</span><br/>
                <a href="tel:${telLien}" style="color:#135bec;font-size:15px;margin-top:2px;display:block;text-decoration:none;">${telephone}</a>
              </td>
            </tr>
            ${
              ville
                ? `<tr>
              <td style="padding:10px 0;border-bottom:1px solid rgba(255,255,255,0.06);">
                <span style="color:#64748b;font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:0.05em;">Ville</span><br/>
                <span style="color:#e2e8f0;font-size:15px;margin-top:2px;display:block;">${ville}</span>
              </td>
            </tr>`
                : ""
            }
          </table>

          <!-- Message -->
          <div style="margin-bottom:28px;">
            <p style="color:#64748b;font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:0.05em;margin:0 0 10px;">Message</p>
            <div style="background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.08);border-radius:8px;padding:16px 20px;">
              <p style="color:#cbd5e1;font-size:15px;line-height:1.7;margin:0;white-space:pre-wrap;">${message}</p>
            </div>
          </div>

          <!-- Reply CTA -->
          <a href="mailto:${email}?subject=${encodeURIComponent(`Re: Votre demande - ${serviceLabel}`)}"
             style="display:inline-block;background:#135bec;color:#fff;font-size:14px;font-weight:700;padding:12px 24px;border-radius:8px;text-decoration:none;">
            Répondre à ${prenom}
          </a>

          <!-- Footer -->
          <p style="color:#374151;font-size:12px;margin:28px 0 0;border-top:1px solid rgba(255,255,255,0.06);padding-top:20px;">
            Reçu le ${now} · jovanbienvenu.com
          </p>

        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

function buildEmailText(payload: ContactPayload): string {
  const lignes = [
    `Service : ${SERVICE_LABELS[payload.service]}`,
    `Nom : ${payload.prenom} ${payload.nom}`,
    `E-mail : ${payload.email}`,
    `Téléphone : ${payload.telephone}`,
  ];
  if (payload.ville) lignes.push(`Ville : ${payload.ville}`);
  return [...lignes, "", "Message :", payload.message].join("\n");
}

const refus = (status: number, error: string) => NextResponse.json({ error }, { status });

const INDISPONIBLE =
  "Le formulaire est indisponible pour le moment. Contactez-moi directement par téléphone.";

export async function POST(request: NextRequest) {
  const cle = process.env.RESEND_API_KEY;
  const boite = process.env.CONTACT_EMAIL;
  if (!cle || !boite) return refus(503, INDISPONIBLE);

  if (Number(request.headers.get("content-length") ?? "0") > TAILLE_MAX)
    return refus(413, "Votre message est trop long.");
  const brut = await request.text();
  if (brut.length > TAILLE_MAX) return refus(413, "Votre message est trop long.");

  let corps: unknown;
  try {
    corps = JSON.parse(brut);
  } catch {
    return refus(400, "Requête invalide.");
  }

  const lu = schema.safeParse(corps);
  if (!lu.success) {
    return refus(400, "Données invalides. Vérifiez que tous les champs obligatoires sont remplis.");
  }
  const payload = lu.data;
  const succes = () =>
    NextResponse.json({ success: true, message: "Votre message a bien été envoyé." }, { status: 200 });

  // Robot probable : même réponse qu'un succès, rien n'est envoyé ni journalisé.
  if (payload.website !== "") return succes();
  if (payload.delaiMs === undefined || payload.delaiMs < DELAI_MIN_MS) return succes();

  try {
    const resend = new Resend(cle);
    const { error } = await resend.emails.send({
      from: "Contact <contact@jovanbienvenu.com>",
      to: boite,
      replyTo: payload.email,
      subject: `Nouveau message - ${SERVICE_LABELS[payload.service]} · ${payload.prenom} ${payload.nom}`,
      html: buildEmailHtml(payload),
      text: buildEmailText(payload),
    });
    if (error) {
      // Jamais le contenu du formulaire : seulement la nature de l'erreur.
      console.error("contact : envoi refusé par Resend", error.name);
      return refus(502, "Erreur d'envoi. Veuillez réessayer ou me contacter directement par téléphone.");
    }
  } catch {
    console.error("contact : Resend injoignable");
    return refus(502, "Erreur d'envoi. Veuillez réessayer ou me contacter directement par téléphone.");
  }

  return succes();
}
