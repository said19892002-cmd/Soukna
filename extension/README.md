# Extension Chrome Swikna

Extension Manifest V3 pour reprendre les annonces Facebook des vendeurs approuvés vers Swikna. Trois modes :

1. **Bouton sur les posts** (`content-script.js`) : un petit bouton rouge injecté en haut à droite de chaque post FB, clic = brouillon dans `/admin/reprises`.
2. **Scan d'une page vendeur** (`popup.html` onglet Scanner) : saisie d'une URL FB, liste des annonces avec cases à cocher, publication en lot.
3. **Surveillance automatique** (`popup.html` onglet Surveillance) : liste de pages approuvées, alarme Chrome toutes les 12h, publication selon les règles photos.

## Architecture

- `manifest.json` : permissions (storage, alarms, activeTab, scripting), host permissions FB/fbcdn + swikna/onrender.
- `background.js` : service worker. Router des messages, gestion des alarmes, POST cross-origin vers Swikna.
- `content-script.js` + `content-script.css` : injection du bouton sur Facebook, extraction texte+photos.
- `fb-extract.js` : sélecteurs FB (texte, URL, images), partage content-script et background.
- `photo-rules.js` : hash perceptuel 8x8, filtre photos noires/uniformes, détection carte titre, max 6 photos, JPEG 900 px 0.72.
- `popup.html/.css/.js` : interface popup.
- `options.html` : réglage de l'origine Swikna et du jeton admin.

## Authentification côté Swikna

Jeton admin dans `admin_extension_tokens`, table distincte du bookmarklet. Le jeton voyage dans le corps JSON (`{ token, ... }`). L'origine `chrome-extension://...` n'envoie pas les cookies swikna.com.

## Routes serveur (hors `/api`)

- `POST /extension/repost` : texte + photos (data: URLs) → brouillon.
- `POST /extension/repost-urls` : repli sans photos (Mode 3 où l'onglet s'est fermé trop tôt).
- `POST /extension/known-urls` : dedup, renvoie les URLs FB déjà reprises.
- `POST /extension/watch-report` : récap Mode 3 stocké dans `extension_watch_reports`.
- `GET  /extension/ping?token=...` : validation rapide d'un jeton.

## Installation côté admin

Voir `/mnt/project-files/etape3-site/extension-chrome/Swikna-extension-chrome-installation.pdf`. En résumé : télécharger le dépôt en zip, `chrome://extensions` mode développeur ON, charger non empaquetée, coller le jeton depuis `/admin/reprises/extension`.

## Kiwi Browser Android (02/01/2027)

Kiwi est Chromium mais son support MV3 peut être instable (le service worker s'endort parfois sans se réveiller proprement). Pour Kiwi, on livre une variante MV2 à côté :

- `manifest-mv2.json` : même code (background.js, content-script.js, popup, options) mais avec une background page persistante (`background.html`) au lieu du service worker MV3.
- `background.html` : page hôte qui charge `background.js` comme module. Chrome MV3 l'ignore, Kiwi MV2 l'utilise.

Pour utiliser la variante MV2 sur Kiwi : renommer `manifest.json` en `manifest-mv3.json` et `manifest-mv2.json` en `manifest.json` AVANT de charger l'extension. Le popup est déjà responsive (pleine largeur sur écran étroit, cibles tactiles plus grandes).

Le code applicatif est strictement identique dans les deux modes. La différence n'est que sur l'enveloppe manifest et sur le mode d'exécution du background.
