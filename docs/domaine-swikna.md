# Brancher swikna.tn sur le site (quand le domaine sera acheté)

Le site tourne sur Render : https://soukna-h19h.onrender.com (cette adresse technique ne change pas).

1. **Acheter swikna.tn** chez un revendeur agréé par l'ATI (liste sur www.registre.tn).
2. **Render** → service du site → *Settings* → *Custom Domains* → *Add Custom Domain* :
   ajouter `swikna.tn`, puis `www.swikna.tn`. Render affiche les enregistrements DNS exacts à créer.
3. **Chez le revendeur (zone DNS)** :
   - `www` : enregistrement **CNAME** vers `soukna-h19h.onrender.com`
   - `swikna.tn` (domaine nu, « @ ») : enregistrement **A** vers l'adresse IP indiquée par Render
     (à ce jour `216.24.57.1` d'après https://render.com/docs/configure-other-dns, à revérifier dans Render).
   - Supprimer les anciens enregistrements A / AAAA du revendeur pour « @ » et « www ».
4. Attendre la vérification dans Render (quelques minutes à quelques heures) : le certificat HTTPS est créé tout seul (gratuit).
5. **Render → Environment** : ajouter `PUBLIC_URL=https://swikna.tn` (liens des e-mails, partages, sitemap), puis redéployer.
6. Option e-mail : `PUSH_CONTACT=mailto:contact@swikna.tn` quand une adresse @swikna.tn existera.

Rien d'autre à changer dans le code : le nom Swikna est déjà partout (titres, logo, PWA, SEO, e-mails).
