# Soukna – V1

Site de petites annonces pour la Tunisie, pensé d'abord pour le téléphone (application web installable, « PWA »).

## Ce que fait la V1
- **Connexion par SMS** : numéro tunisien + code à 6 chiffres. Le numéro n'est jamais montré aux autres.
- **Publier une annonce en 3 étapes** : photos (jusqu'à 8, compressées, position GPS effacée), description + catégorie, prix + lieu.
- **Feed plein écran** façon Reels, avec un mode **« Pour toi »** (personnalisé, désactivable) et un mode **« Récent »**.
- **Recherche** par mot, catégorie, gouvernorat, prix. Comprend le français, l'arabe et la darija (karhba, كرهبة, dar, kra…).
- **Messagerie** intégrée entre acheteur et vendeur, avec compteur de messages non lus.
- **Favoris**, **partage** WhatsApp / partage natif du téléphone.
- **Signalement** des annonces, masquage automatique après 3 signalements, écran de **modération** pour les admins.
- **Français et arabe** (affichage de droite à gauche).
- **Droits des utilisateurs** (loi 2004-63) : téléchargement de ses données, suppression du compte.
- Pages **Conditions d'utilisation** et **Confidentialité** (brouillons à faire relire par un avocat).

## Sécurité
Sessions dans des cookies protégés (httpOnly), seuls des empreintes des jetons et des codes SMS sont stockées, limites d'essais sur les codes et les envois, protection contre les requêtes venant d'autres sites, en-têtes de sécurité stricts (CSP), échappement systématique du contenu affiché.

## Lancer en local (développeur)
```bash
npm install
export DATABASE_URL=postgres://postgres@localhost/soukna DEMO_SHOW_CODE=true
npm run seed   # annonces de démonstration
npm run dev    # http://localhost:3000
```

## Mettre en ligne
- **Test gratuit** : `render.yaml` permet un déploiement en un clic sur Render (Francfort). Les codes SMS s'affichent à l'écran (mode test).
- **Production** (~5–10 €/mois) : un VPS (Hetzner/OVH) avec `docker compose up -d` (app + PostgreSQL + HTTPS automatique via Caddy). Remplir `.env` à partir de `.env.example`, et définir `DB_PASSWORD` et `DOMAIN`.

## Avant le vrai lancement
- Choisir un fournisseur SMS (Twilio déjà branché, ou un opérateur tunisien) et passer `DEMO_SHOW_CODE=false`.
- Sauvegardes quotidiennes chiffrées de la base, Cloudflare devant le site.
- Déclaration INPDP + relecture juridique des textes.
- Déplacer les photos vers un stockage objet (Cloudflare R2) quand le volume grossit.
