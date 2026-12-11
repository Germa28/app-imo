# Assistant WhatsApp 24 h/24 (n8n)

Un agent répond aux clients sur WhatsApp, à toute heure : appartements libres pour leurs dates, prix exact,
lien de réservation déjà rempli, état d'une réservation. Il lit le site en direct : aucun prix n'est recopié à la main.

## 1. Activer l'accès dans l'application

Administration → **Paramètres → Assistant WhatsApp** → « Activer et générer le jeton ».
Copiez le jeton (il commence par `asst_`) : il ne s'affiche qu'une fois.

Test rapide depuis le VPS :

```bash
curl -H "Authorization: Bearer asst_VOTRE_JETON" https://VOTRE-DOMAINE/api/assistant/catalogue
curl -H "Authorization: Bearer asst_VOTRE_JETON" "https://VOTRE-DOMAINE/api/assistant/disponibilites?arrivee=2027-01-10&depart=2027-01-13&voyageurs=2"
```

## 2. Importer le workflow dans n8n

1. n8n → **Workflows → Import from File** → `deploy/n8n/assistant-whatsapp.json`.
2. Remplacez `https://immo-demo.kadidigit.com` par votre domaine dans les 3 outils (`catalogue`, `disponibilites`, `reservation`).
3. Créez les identifiants (Credentials) :
   - **Jeton assistant immo** : type *Header Auth*, nom `Authorization`, valeur `Bearer asst_VOTRE_JETON`. Sélectionnez-le dans les 3 outils.
   - **WhatsApp (application Meta)** pour le déclencheur et **WhatsApp (envoi)** pour la réponse (WhatsApp Business Cloud API).
   - **OpenAI** pour le modèle (ou remplacez le nœud par *Anthropic Chat Model* / *Google Gemini Chat Model*).
4. Dans « Répondre sur WhatsApp », remplacez `VOTRE_PHONE_NUMBER_ID` par l'identifiant du numéro (tableau de bord Meta).
5. Activez le workflow.

## 3. Ce que l'assistant sait faire

| Le client écrit | L'assistant |
|---|---|
| « Un studio du 10 au 13 janvier pour 2 ? » | appelle `disponibilites`, propose 3 appartements max avec total et lien |
| « Vous avez quoi au mois à Haie Vive ? » | appelle `catalogue` puis `disponibilites` avec `mois=` |
| « Où en est RES-ABC123 ? » | appelle `reservation` avec son numéro WhatsApp |
| Réclamation, négociation | donne le numéro de l'équipe et passe la main |

Il ne réserve pas et n'encaisse rien dans la conversation : le lien mène à la page de réservation,
où les dates sont bloquées et le paiement se fait par Mobile Money.

## Sécurité

- L'API est en lecture seule et ne donne aucune donnée personnelle, sauf l'état d'une réservation quand la
  référence ET le numéro de téléphone correspondent.
- « Désactiver l'assistant » dans Paramètres coupe l'accès immédiatement ; « Générer un nouveau jeton » invalide l'ancien.
