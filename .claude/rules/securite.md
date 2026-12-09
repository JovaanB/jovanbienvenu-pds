# Sécurité du site

- `POST /api/contact` est la seule route publique. Elle répond 503 sans
  `RESEND_API_KEY` ou sans `CONTACT_EMAIL`, puis vérifie la taille (10 000
  caractères), le schéma Zod strict, le pot de miel `website` et la durée de
  remplissage, et n'envoie qu'ensuite.
- Chaque champ du formulaire est échappé dans le HTML de l'e-mail ; `service`
  ne vient que de `SERVICE_LABELS`. Aucun champ ne part dans un log, une
  erreur ou une réponse : le journal ne reçoit que `error.name`.
- Le formulaire envoie exactement les champs du schéma : un champ nommé ajouté
  au formulaire s'ajoute aussi au schéma, sinon tout envoi répond 400. Ses
  `maxLength` suivent les bornes du schéma.
- La durée de remplissage (`delaiMs`) se mesure dans le navigateur par
  `performance.now()` : jamais une heure du navigateur comparée à celle du
  serveur.
- Tout JSON-LD passe par `serialiserJsonLd` (`lib/json-ld.ts`), jamais par
  `JSON.stringify` seul.
- Les en-têtes de sécurité vivent dans `next.config.ts`. Ajouter un script
  tiers, un iframe ou un formulaire externe impose de revoir la CSP.
- La limite de débit de `/api/contact` vit dans le pare-feu Vercel (à créer :
  Tes actions de HQ). Tant qu'elle manque, la route n'a aucune limite.
- Le dépôt est public : aucun fichier `.env*`, aucune clé ni adresse de
  réception dans le code. Victor relit toute modification de la route.
