# Vérifier les numéros par WhatsApp (gratuit)

Le membre appuie sur « Vérifier avec WhatsApp » dans son profil. WhatsApp s'ouvre avec un message tout prêt (« … Code SWK-123456 ») adressé au numéro de Swikna. Il l'envoie. Meta transmet le message au site (webhook `/webhooks/whatsapp`, signature vérifiée), et le numéro d'expéditeur devient le numéro vérifié du compte. Les messages reçus sont gratuits, la réponse « ✅ vérifié » aussi (fenêtre de service de 24 h). Aucun SMS, marche dans tous les pays.

Tant que les variables ci-dessous ne sont pas posées, le bouton n'apparaît pas.

## Variables Render
| Variable | Valeur |
|---|---|
| `WA_NUMBER` | numéro WhatsApp de Swikna, chiffres avec indicatif (ex. `21650123456`) |
| `WA_VERIFY_TOKEN` | un mot inventé, recopié dans Meta (champ « Verify token ») |
| `WA_APP_SECRET` | Meta → l'app → Paramètres → Général → « Clé secrète » |
| `WA_TOKEN` | jeton permanent d'un utilisateur système (facultatif : pour répondre « ✅ ») |
| `WA_PHONE_ID` | WhatsApp → Configuration de l'API → « ID du numéro de téléphone » (facultatif) |

Webhook Meta : URL `https://swikna.com/webhooks/whatsapp`, champ abonné : `messages`.
