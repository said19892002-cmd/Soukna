-- Swikna : schéma de base de données (PostgreSQL 14+)
CREATE EXTENSION IF NOT EXISTS unaccent;

CREATE TABLE IF NOT EXISTS users (
  id            BIGSERIAL PRIMARY KEY,
  phone         TEXT UNIQUE NOT NULL,           -- format +216XXXXXXXX, jamais montré aux autres
  display_name  TEXT,
  governorate   TEXT,
  lang          TEXT NOT NULL DEFAULT 'fr',
  personalize   BOOLEAN NOT NULL DEFAULT TRUE,  -- feed « Pour toi » activé ou non
  role          TEXT NOT NULL DEFAULT 'user',   -- 'user' | 'admin'
  banned        BOOLEAN NOT NULL DEFAULT FALSE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS otp_codes (
  id          BIGSERIAL PRIMARY KEY,
  phone       TEXT NOT NULL,
  code_hash   TEXT NOT NULL,
  attempts    INT NOT NULL DEFAULT 0,
  expires_at  TIMESTAMPTZ NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS otp_phone_idx ON otp_codes(phone, created_at DESC);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash  TEXT PRIMARY KEY,                 -- on ne stocke que l'empreinte du jeton
  user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at  TIMESTAMPTZ NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS listings (
  id           BIGSERIAL PRIMARY KEY,
  user_id      BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title        TEXT NOT NULL,
  description  TEXT NOT NULL DEFAULT '',
  price        INTEGER,                         -- en dinars (TND), NULL = à débattre
  category     TEXT NOT NULL,
  governorate  TEXT NOT NULL,
  city         TEXT NOT NULL DEFAULT '',
  status       TEXT NOT NULL DEFAULT 'active',  -- active | sold | hidden | deleted
  views        INTEGER NOT NULL DEFAULT 0,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  bumped_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS listings_feed_idx ON listings(status, bumped_at DESC);
CREATE INDEX IF NOT EXISTS listings_cat_idx ON listings(category, governorate);

CREATE TABLE IF NOT EXISTS photos (
  id          BIGSERIAL PRIMARY KEY,
  listing_id  BIGINT REFERENCES listings(id) ON DELETE CASCADE,
  user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  position    INT NOT NULL DEFAULT 0,
  full_data   BYTEA,                            -- stockage « db » (test) ; en prod : stockage objet
  thumb_data  BYTEA,
  storage_key TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS photos_listing_idx ON photos(listing_id, position);

CREATE TABLE IF NOT EXISTS favorites (
  user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  listing_id  BIGINT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, listing_id)
);

CREATE TABLE IF NOT EXISTS conversations (
  id          BIGSERIAL PRIMARY KEY,
  listing_id  BIGINT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  buyer_id    BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  seller_id   BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  last_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (listing_id, buyer_id)
);

CREATE TABLE IF NOT EXISTS messages (
  id               BIGSERIAL PRIMARY KEY,
  conversation_id  BIGINT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id        BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body             TEXT NOT NULL,
  read_at          TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS messages_conv_idx ON messages(conversation_id, id);

-- Signaux pour le feed « Pour toi » : uniquement catégorie / gouvernorat / prix,
-- supprimés si l'utilisateur désactive la personnalisation, purgés après 90 jours.
CREATE TABLE IF NOT EXISTS interest_events (
  id          BIGSERIAL PRIMARY KEY,
  user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind        TEXT NOT NULL,                    -- view | favorite | message | search
  category    TEXT,
  governorate TEXT,
  price       INTEGER,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS interest_user_idx ON interest_events(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS reports (
  id           BIGSERIAL PRIMARY KEY,
  listing_id   BIGINT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  reporter_id  BIGINT REFERENCES users(id) ON DELETE SET NULL,
  reason       TEXT NOT NULL,
  status       TEXT NOT NULL DEFAULT 'open',    -- open | done
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Lot 4 : abonnements aux vendeurs et notifications
CREATE TABLE IF NOT EXISTS follows (
  follower_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  seller_id   BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (follower_id, seller_id)
);
CREATE INDEX IF NOT EXISTS follows_seller_idx ON follows(seller_id);

CREATE TABLE IF NOT EXISTS push_subs (
  id         BIGSERIAL PRIMARY KEY,
  user_id    BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  endpoint   TEXT UNIQUE NOT NULL,
  p256dh     TEXT NOT NULL,
  auth       TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
ALTER TABLE users ADD COLUMN IF NOT EXISTS notify BOOLEAN NOT NULL DEFAULT TRUE;

-- Lot 5 : infos utiles en Tunisie + alertes de recherche
ALTER TABLE listings ADD COLUMN IF NOT EXISTS negotiable BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE listings ADD COLUMN IF NOT EXISTS exchange BOOLEAN NOT NULL DEFAULT FALSE;   -- échange / troc possible
ALTER TABLE listings ADD COLUMN IF NOT EXISTS delivery BOOLEAN NOT NULL DEFAULT FALSE;   -- livraison possible
ALTER TABLE listings ADD COLUMN IF NOT EXISTS condition TEXT;                             -- new | likenew | good | repair
ALTER TABLE users ADD COLUMN IF NOT EXISTS whatsapp BOOLEAN NOT NULL DEFAULT FALSE;       -- accepte d'être contacté sur WhatsApp

CREATE TABLE IF NOT EXISTS saved_searches (
  id          BIGSERIAL PRIMARY KEY,
  user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  q           TEXT NOT NULL DEFAULT '',
  category    TEXT,
  governorate TEXT,
  min_price   INTEGER,
  max_price   INTEGER,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS saved_searches_user_idx ON saved_searches(user_id);

-- Lot 9 : connexion par e-mail (gratuite) ; le téléphone devient facultatif
ALTER TABLE users ADD COLUMN IF NOT EXISTS email TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS users_email_idx ON users(lower(email));
ALTER TABLE users ALTER COLUMN phone DROP NOT NULL;

-- Lot 11 : sous-catégories et caractéristiques (marque, année, km, carburant, pièces, RAM…)
ALTER TABLE listings ADD COLUMN IF NOT EXISTS subcategory TEXT;
ALTER TABLE listings ADD COLUMN IF NOT EXISTS attrs JSONB NOT NULL DEFAULT '{}'::jsonb;
CREATE INDEX IF NOT EXISTS listings_sub_idx ON listings(category, subcategory);
CREATE INDEX IF NOT EXISTS listings_attrs_idx ON listings USING GIN (attrs);
ALTER TABLE saved_searches ADD COLUMN IF NOT EXISTS subcategory TEXT;
ALTER TABLE saved_searches ADD COLUMN IF NOT EXISTS filters JSONB NOT NULL DEFAULT '{}'::jsonb;

-- Lot 13 : Rjab apprend (phrases non comprises, anonymes ; mots et phrases appris par l'admin)
CREATE TABLE IF NOT EXISTS rjab_misses (
  id         BIGSERIAL PRIMARY KEY,
  text       TEXT NOT NULL,
  lang       TEXT,
  handled    BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS rjab_misses_idx ON rjab_misses(handled, created_at DESC);
CREATE TABLE IF NOT EXISTS rjab_learned (
  id         BIGSERIAL PRIMARY KEY,
  kind       TEXT NOT NULL CHECK (kind IN ('intent','word')),
  text       TEXT NOT NULL,
  value      TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Lot 2 croissance : invitations de la bêta
ALTER TABLE users ADD COLUMN IF NOT EXISTS invited_by BIGINT REFERENCES users(id) ON DELETE SET NULL;

-- Lot 3 confiance : avis de l'acheteur sur le vendeur (après un vrai échange de messages)
CREATE TABLE IF NOT EXISTS reviews (
  id          BIGSERIAL PRIMARY KEY,
  listing_id  BIGINT REFERENCES listings(id) ON DELETE SET NULL,
  reviewer_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  seller_id   BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rating      SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment     TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (listing_id, reviewer_id)
);
CREATE INDEX IF NOT EXISTS reviews_seller_idx ON reviews(seller_id, created_at DESC);

-- Administration (bêta) : vérification, suspension, journal des actions des admins.
ALTER TABLE users ADD COLUMN IF NOT EXISTS verified BOOLEAN NOT NULL DEFAULT FALSE;   -- « Vérifié par Swikna »
ALTER TABLE users ADD COLUMN IF NOT EXISTS suspended_until TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS mod_note TEXT;                             -- raison de la dernière sanction
CREATE TABLE IF NOT EXISTS admin_log (
  id          BIGSERIAL PRIMARY KEY,
  admin_id    BIGINT REFERENCES users(id) ON DELETE SET NULL,
  action      TEXT NOT NULL,
  target_type TEXT NOT NULL,          -- user | listing | report
  target_id   BIGINT,
  details     TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS admin_log_idx ON admin_log(created_at DESC);
ALTER TABLE listings ADD COLUMN IF NOT EXISTS mod_note TEXT;   -- message de l'équipe au vendeur (annonce « à corriger »)
-- Suppressions faites par les membres (RGPD / INPDP) : messages effacés, conversations retirées de sa liste, annonces purgées après 30 jours.
ALTER TABLE messages ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS hidden_buyer BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS hidden_seller BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE listings ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
-- Mots interdits ajoutés par l'admin (en plus de la liste intégrée du filtre anti-grossièretés).
CREATE TABLE IF NOT EXISTS bad_words (word TEXT PRIMARY KEY, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
-- Rjab apprend tout seul : liens « phrase ratée → reformulation comprise », appris après 2 fois.
CREATE TABLE IF NOT EXISTS rjab_auto (
  text TEXT NOT NULL, kind TEXT NOT NULL, value TEXT NOT NULL, n INT NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY (text, kind, value)
);
ALTER TABLE rjab_learned ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'admin';   -- admin | auto

-- Lot 15 : Rjab multilingue, cerveau de Rjab, inscription complète, numéro sur l'annonce, blocage, expiration.
-- Phrases de Rjab réécrites par l'admin (les phrases de base sont dans src/rjab-replies.js).
CREATE TABLE IF NOT EXISTS rjab_replies (
  key TEXT NOT NULL, lang TEXT NOT NULL, text TEXT NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY (key, lang)
);
-- Mots du cerveau ajoutés dans /admin : mot → catégorie (cat) ou gouvernorat (gov) ; enabled=false retire un mot de base.
CREATE TABLE IF NOT EXISTS rjab_words (
  id BIGSERIAL PRIMARY KEY, word TEXT NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('cat','gov','syn')), value TEXT NOT NULL,
  lang TEXT, enabled BOOLEAN NOT NULL DEFAULT TRUE, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), UNIQUE (word, kind)
);
ALTER TABLE rjab_learned ADD COLUMN IF NOT EXISTS lang TEXT;
-- Mots autorisés malgré le filtre (faux positifs : « Nike », « Kosta »…).
CREATE TABLE IF NOT EXISTS good_words (word TEXT PRIMARY KEY, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
-- Inscription : prénom, nom, adresse (privés ; en public seulement « Prénom N. » et le gouvernorat).
ALTER TABLE users ADD COLUMN IF NOT EXISTS first_name TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_name TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS address TEXT;
-- Homme / femme (profil) : Rjab parle au masculin ou au féminin. Vide = il reste neutre.
ALTER TABLE users ADD COLUMN IF NOT EXISTS gender TEXT CHECK (gender IN ('M', 'F'));
-- Numéro affiché sur l'annonce (choix du vendeur, annonce par annonce) et nombre d'appuis sur « Afficher le numéro ».
ALTER TABLE listings ADD COLUMN IF NOT EXISTS show_phone BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE listings ADD COLUMN IF NOT EXISTS phone_clicks INTEGER NOT NULL DEFAULT 0;
-- Annonces qui expirent après 60 jours (prolongeables en un clic), rappel 5 jours avant.
ALTER TABLE listings ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;
ALTER TABLE listings ALTER COLUMN expires_at SET DEFAULT now() + interval '60 days';
UPDATE listings SET expires_at = greatest(bumped_at, now()) + interval '60 days' WHERE expires_at IS NULL;
ALTER TABLE listings ADD COLUMN IF NOT EXISTS expiry_warned BOOLEAN NOT NULL DEFAULT FALSE;
CREATE INDEX IF NOT EXISTS listings_expires_idx ON listings(status, expires_at);
-- Un membre en bloque un autre : plus de nouveaux messages entre eux.
CREATE TABLE IF NOT EXISTS user_blocks (
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE, blocked_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY (user_id, blocked_id)
);

-- Vérification du numéro par WhatsApp (gratuit : c'est le membre qui nous écrit, lien wa.me pré-rempli avec un code)
ALTER TABLE users ADD COLUMN IF NOT EXISTS phone_verified_at TIMESTAMPTZ;
CREATE TABLE IF NOT EXISTS phone_checks (
  code       TEXT PRIMARY KEY,
  user_id    BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Signalement d'un message privé par la personne qui l'a reçu. Personne ne lit les conversations :
-- seul le message signalé est copié ici (texte figé, même si l'auteur l'efface ensuite) pour que l'équipe puisse juger.
-- Effacé avec le compte de l'auteur ; les signalements traités sont purgés après 90 jours.
CREATE TABLE IF NOT EXISTS message_reports (
  id              BIGSERIAL PRIMARY KEY,
  message_id      BIGINT REFERENCES messages(id) ON DELETE SET NULL,
  conversation_id BIGINT REFERENCES conversations(id) ON DELETE SET NULL,
  sender_id       BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reporter_id     BIGINT REFERENCES users(id) ON DELETE SET NULL,
  body            TEXT NOT NULL,
  reason          TEXT,
  status          TEXT NOT NULL DEFAULT 'open',    -- open | done
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  done_at         TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS message_reports_once ON message_reports(message_id, reporter_id);
CREATE INDEX IF NOT EXISTS message_reports_open ON message_reports(status, created_at DESC);

-- Rjab hybride : réponses obtenues de Groq (Llama) quand ses règles ne suffisaient pas, retenues pour répondre seul la fois suivante.
CREATE TABLE IF NOT EXISTS rjab_ai_answers (
  id BIGSERIAL PRIMARY KEY, key TEXT NOT NULL, text TEXT NOT NULL, lang TEXT NOT NULL, reply TEXT NOT NULL,
  hits INTEGER NOT NULL DEFAULT 0, enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(), last_used TIMESTAMPTZ, UNIQUE (key, lang)
);

-- Panneau Rjab × Groq : d'où vient la réponse (groq = en direct, groq_batch = session d'apprentissage de l'admin).
ALTER TABLE rjab_ai_answers ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'groq';

-- 👍 / 👎 des visiteurs sous les réponses de Rjab (anonyme : ni compte ni adresse, purge à 90 jours).
CREATE TABLE IF NOT EXISTS rjab_votes (
  id BIGSERIAL PRIMARY KEY, text TEXT NOT NULL, reply TEXT NOT NULL, lang TEXT, intent TEXT, source TEXT NOT NULL DEFAULT 'rules',
  vote SMALLINT NOT NULL CHECK (vote IN (-1, 1)), handled BOOLEAN NOT NULL DEFAULT false, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS rjab_votes_idx ON rjab_votes(created_at DESC);
ALTER TABLE rjab_ai_answers ADD COLUMN IF NOT EXISTS up INTEGER NOT NULL DEFAULT 0;
ALTER TABLE rjab_ai_answers ADD COLUMN IF NOT EXISTS down INTEGER NOT NULL DEFAULT 0;
-- Correction de l'admin sur une réponse (source 'admin') : sa note (« mot marocain », « hors sujet »…).
ALTER TABLE rjab_ai_answers ADD COLUMN IF NOT EXISTS note TEXT;
-- Mots corrigés par l'admin : « mauvais mot » → « bon mot », appliqué tout de suite à toutes les réponses de Rjab.
CREATE TABLE IF NOT EXISTS rjab_fixes (bad TEXT PRIMARY KEY, good TEXT NOT NULL DEFAULT '', note TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now());

-- Dons gratuits : annonce sans prix, pas de négociation, badge « Gratuit ».
ALTER TABLE listings ADD COLUMN IF NOT EXISTS is_gift BOOLEAN NOT NULL DEFAULT FALSE;
CREATE INDEX IF NOT EXISTS listings_gift_idx ON listings(status, bumped_at DESC) WHERE is_gift;

-- Bureau virtuel (lot 18) : équipe de 4 personas IA (Leïla, Hichem, Amira, Walid) qui préparent des brouillons
-- pour l'admin la nuit (3h-6h Tunis), rien ne sort du site sans validation.
CREATE TABLE IF NOT EXISTS bureau_tasks (
  id BIGSERIAL PRIMARY KEY,
  day DATE NOT NULL,
  persona TEXT NOT NULL,                              -- leila | hichem | amira | walid
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'todo',                -- todo | doing | done | skipped
  result TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  done_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS bureau_tasks_day_idx ON bureau_tasks(day DESC, persona);

-- Brouillons produits : posts, DM, idées, rapports. Chaque ligne attend ta validation.
CREATE TABLE IF NOT EXISTS bureau_drafts (
  id BIGSERIAL PRIMARY KEY,
  day DATE NOT NULL,
  persona TEXT NOT NULL,
  kind TEXT NOT NULL,                                 -- post_fb | post_ig | dm_pro | idea | report | video_script | summary
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  meta JSONB NOT NULL DEFAULT '{}'::jsonb,            -- cible (ex: nom du pro), image hints, ville, catégorie...
  status TEXT NOT NULL DEFAULT 'pending',             -- pending | approved | rejected
  admin_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  decided_at TIMESTAMPTZ,
  decided_by BIGINT REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS bureau_drafts_day_idx ON bureau_drafts(day DESC, persona);
CREATE INDEX IF NOT EXISTS bureau_drafts_status_idx ON bureau_drafts(status, created_at DESC);

-- Fil interne du bureau : qui parle à qui. C'est le « petit Slack » visible dans /admin/bureau.
CREATE TABLE IF NOT EXISTS bureau_messages (
  id BIGSERIAL PRIMARY KEY,
  day DATE NOT NULL,
  from_who TEXT NOT NULL,                             -- leila | hichem | amira | walid | admin | system
  to_who TEXT,                                        -- NULL = fil général
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS bureau_messages_day_idx ON bureau_messages(day DESC, created_at);

-- Double sécurité TOTP pour /admin/bureau (code à 6 chiffres d'une appli type Google Authenticator, gratuit, sans SMS).
-- secret_b32 : secret en base32 (format TOTP). backup_codes : 8 codes de secours hachés (un seul usage).
CREATE TABLE IF NOT EXISTS admin_totp (
  user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  secret_b32 TEXT,                                    -- NULL tant que pas confirmé par un code valide
  pending_b32 TEXT,                                   -- en cours de configuration (QR affiché, pas encore validé)
  backup_codes TEXT[] NOT NULL DEFAULT '{}',          -- codes hachés SHA256, retirés à l'usage
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  activated_at TIMESTAMPTZ
);

-- Jeton de passage TOTP : court (12 h), prouve que l'admin a validé un code 2FA dans sa session.
CREATE TABLE IF NOT EXISTS admin_totp_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS admin_totp_sessions_user ON admin_totp_sessions(user_id);

-- Journal des publications Meta (Facebook Page + Instagram pro) envoyées depuis le bureau virtuel.
-- Chaque ligne correspond à une tentative : réussie, elle garde l'URL du post ; échouée, elle garde l'erreur.
CREATE TABLE IF NOT EXISTS meta_posts (
  id BIGSERIAL PRIMARY KEY,
  draft_id BIGINT REFERENCES bureau_drafts(id) ON DELETE SET NULL,
  platform TEXT NOT NULL,                             -- facebook | instagram
  external_id TEXT,                                   -- id Meta du post ou du média
  external_url TEXT,                                  -- URL publique du post quand disponible
  status TEXT NOT NULL,                               -- published | failed
  error TEXT,
  meta JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS meta_posts_draft_idx ON meta_posts(draft_id);
CREATE INDEX IF NOT EXISTS meta_posts_created_idx ON meta_posts(created_at DESC);

-- Lot 19 (26/12) : reprise d'annonces Facebook. L'admin voit une annonce sur Facebook, prépare un
-- brouillon chez nous (texte, photos, numéro, lien profil FB, langue du vendeur), envoie à la main
-- un message privé sur Messenger et, une fois le OUI reçu, publie l'annonce en 1 tap. L'annonce
-- est publiée au nom du compte admin, avec mention en description de l'accord du vendeur.
CREATE TABLE IF NOT EXISTS repost_drafts (
  id BIGSERIAL PRIMARY KEY,
  admin_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  fb_link TEXT NOT NULL DEFAULT '',             -- lien du post Facebook (ou du profil)
  fb_profile TEXT NOT NULL DEFAULT '',          -- lien vers le profil Facebook du vendeur
  fb_text TEXT NOT NULL DEFAULT '',             -- texte de l'annonce copié depuis Facebook
  lang TEXT NOT NULL DEFAULT 'ar',              -- ar | tn | fr : langue du message au vendeur
  seller_name TEXT NOT NULL DEFAULT '',
  seller_phone TEXT NOT NULL DEFAULT '',        -- +216XXXXXXXX
  title TEXT NOT NULL DEFAULT '',
  price INTEGER,
  category TEXT NOT NULL DEFAULT '',
  governorate TEXT NOT NULL DEFAULT '',
  photo_ids BIGINT[] NOT NULL DEFAULT '{}',     -- ids dans la table photos (user_id = admin_id)
  message TEXT NOT NULL DEFAULT '',             -- message privé rédigé pour le vendeur
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','sent','yes','no','published')),
  listing_id BIGINT REFERENCES listings(id) ON DELETE SET NULL,
  sent_at TIMESTAMPTZ,
  decided_at TIMESTAMPTZ,
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS repost_drafts_status_idx ON repost_drafts(status, created_at DESC);
CREATE INDEX IF NOT EXISTS repost_drafts_admin_idx ON repost_drafts(admin_id, created_at DESC);

-- Lot « Visiteurs anonymes » (28/12) : comptage maison des passages sur le site,
-- pour que le PDG voie dans /admin si des gens viennent et ce qu'ils regardent,
-- sans Google Analytics et sans identifier personne. On stocke par passage :
--   - vid : un identifiant au hasard posé dans un cookie (30 jours), jamais relié au compte ;
--   - path : le chemin de la page (/ , /annonce/42, /sell, /admin reste exclu côté client) ;
--   - lang : langue affichée (fr | ar | en) ;
--   - is_mobile : téléphone ou PC, déduit de l'écran (window.innerWidth < 900).
-- On ne garde PAS : adresse IP, user-agent complet, email, téléphone, user_id,
-- referrer externe ni coordonnées. Purge 30 j (cleanup() dans server.js).
CREATE TABLE IF NOT EXISTS page_views (
  id         BIGSERIAL PRIMARY KEY,
  vid        TEXT NOT NULL,                            -- identifiant anonyme, 16 car. hex
  path       TEXT NOT NULL,                            -- chemin canonique, max 200 car.
  lang       TEXT,                                     -- fr | ar | en
  is_mobile  BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS page_views_created_idx ON page_views(created_at DESC);
CREATE INDEX IF NOT EXISTS page_views_vid_idx ON page_views(vid, created_at DESC);

-- Bouton Facebook (bookmarklet) : un jeton par admin, qu'il copie dans un lien
-- posé dans la barre des favoris de son navigateur. Depuis un post Facebook où
-- il est connecté, un clic sur le bouton envoie l'URL, le texte et les images
-- vers /admin/reprises/bookmarklet. Le jeton tient lieu d'authentification
-- (CORS cross-origin, les cookies Swikna ne passent pas depuis facebook.com).
CREATE TABLE IF NOT EXISTS admin_bookmarklet_tokens (
  id BIGSERIAL PRIMARY KEY,
  admin_id BIGINT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at TIMESTAMPTZ
);

-- Extension Chrome (02/01/2027) : une extension Manifest V3 que le PDG
-- installe sur son Chrome. Trois modes (clic sur un post FB, scan d'une page
-- vendeur, surveillance automatique toutes les 12h). Comme le bookmarklet,
-- l'authentification passe par un jeton dans le corps JSON : l'origine
-- chrome-extension:// n'envoie pas les cookies swikna.com. Table distincte de
-- admin_bookmarklet_tokens pour qu'une rotation d'un jeton ne tue pas l'autre.
CREATE TABLE IF NOT EXISTS admin_extension_tokens (
  id BIGSERIAL PRIMARY KEY,
  admin_id BIGINT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at TIMESTAMPTZ
);

-- Journal des actions de l'extension : chaque reprise créée et sa source.
-- Sert à afficher un récap dans /admin/reprises/extension et à diagnostiquer
-- quand l'extension se trompe.
CREATE TABLE IF NOT EXISTS extension_events (
  id BIGSERIAL PRIMARY KEY,
  admin_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,                           -- 'repost'
  fb_url TEXT NOT NULL DEFAULT '',
  draft_id BIGINT REFERENCES repost_drafts(id) ON DELETE SET NULL,
  photo_count INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'button',        -- 'button' | 'scan' | 'watch'
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS extension_events_admin_idx ON extension_events(admin_id, created_at DESC);

-- Rapports du cycle de surveillance (Mode 3), envoyés toutes les 12h.
-- Contient la liste des pages vérifiées et ce qui a été publié.
CREATE TABLE IF NOT EXISTS extension_watch_reports (
  id BIGSERIAL PRIMARY KEY,
  admin_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  report JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS extension_watch_reports_admin_idx ON extension_watch_reports(admin_id, created_at DESC);

-- Index pour la déduplication côté serveur (Mode 2 et Mode 3) : on retrouve
-- vite les brouillons d'un admin pour une URL FB donnée.
CREATE INDEX IF NOT EXISTS repost_drafts_fb_link_idx ON repost_drafts(admin_id, fb_link) WHERE fb_link <> '';
