# Brancher swikna.com et swikna.fr sur le site

Domaines achetés chez OVH le 14/12/2026 : swikna.com, swikna.fr, swikna.online (pour plus tard).
Adresse principale : **swikna.com**. Les autres renvoient vers elle (redirection 301 faite par le serveur).

## 1. Render (Settings → Custom Domains du service soukna)
- Ajouter `swikna.com` (Render ajoute `www.swikna.com` tout seul, redirigé vers swikna.com).
- Ajouter `swikna.fr` (Render ajoute `www.swikna.fr`).
- Le forfait Hobby inclut 2 domaines ; au-delà 0,25 $/mois. Si Render affiche un prix pour swikna.fr, ne pas l'ajouter
  et utiliser à la place la redirection gratuite d'OVH (swikna.fr → https://swikna.com).

## 2. OVH (Web Cloud → Noms de domaine → swikna.com → Zone DNS), pareil pour swikna.fr
- Ligne **A** sur le domaine nu (sous-domaine vide) : remplacer l'IP par `216.24.57.1` (valeur Render, docs render.com/docs/configure-other-dns).
- Supprimer les lignes **AAAA** du domaine nu et de `www`.
- `www` : supprimer l'ancienne ligne A/CNAME et créer **CNAME** `www` → `soukna-h19h.onrender.com.`
- NE PAS toucher aux lignes **MX**, **TXT** (SPF, DKIM), **SRV**, `autodiscover`, `zimbra` : ce sont celles des e-mails.

## 3. Retour dans Render
- Cliquer **Verify** sur chaque domaine (quelques minutes à quelques heures). Le cadenas HTTPS arrive tout seul.
- Variables d'environnement : `PUBLIC_URL=https://swikna.com`, `CANONICAL_HOST=swikna.com`,
  `PUSH_CONTACT=mailto:contact@swikna.com`.

## 4. E-mail contact@swikna.com (Zimbra Starter OVH)
- Web Cloud → E-mails → Zimbra : créer une organisation, onglet « Domaines associés » → ajouter swikna.com
  (configuration recommandée = DNS automatiques), onglet « Compte email » → Nouveau compte → `contact@swikna.com`.
- Webmail : https://www.ovhcloud.com/fr/mail/
