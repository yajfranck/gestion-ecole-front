# Gestion École — frontend

Application Angular 20 (composants autonomes, TypeScript strict, RxJS 7, Tailwind CSS 4) de gestion des établissements scolaires. Elle consomme l'API Spring Boot du dépôt voisin `../gestion-ecole`.

## Démarrage

Prérequis : la version de Node indiquée dans `.nvmrc` et, pour les tests, Google Chrome.

```sh
npm ci
npm start              # http://localhost:4200, configuration par défaut
npm run start:local    # configuration locale (src/environments/environment.local.ts)
npm run build          # sortie dans dist/
```

L'adresse de l'API vient de `src/environments/`. Le backend se lance depuis son propre dépôt ; voir sa documentation ci-dessous.

## Tests et vérifications

```sh
npm test -- --watch=false --browsers=ChromeHeadless
python3 scripts/audit-permissions.py --backend ../gestion-ecole          # compare les permissions au backend
python3 scripts/audit-permissions.py --backend ../gestion-ecole --write  # actualise le catalogue et docs/frontend-permission-endpoints.md
```

## Structure

| Dossier | Contenu |
|---|---|
| `src/app/core` | Session, intercepteurs (authentification, permissions, licence), guards, règles d'accès |
| `src/app/components` | Écrans, rangés par domaine et chargés à la demande depuis `app.routes.ts` |
| `src/app/service`, `src/app/models` | Appels HTTP et types des contrats, par domaine |
| `src/app/shared` | Composants et fonctions communs : fenêtres, confirmations, actions de tableau, erreurs |
| `src/app/testing` | Données et doubles partagés par les tests |
| `src/styles.css` | Couleurs et classes communes de l'interface |

Les contrôles d'accès de l'interface complètent ceux du serveur, sans les remplacer.

## Documentation

- Métier : [`../gestion-ecole/README.md`](../gestion-ecole/README.md)
- API : [`../gestion-ecole/doc-api.md`](../gestion-ecole/doc-api.md) et [`../gestion-ecole/swagger.yaml`](../gestion-ecole/swagger.yaml)
- Particularités du frontend : dossier [`docs`](docs)
