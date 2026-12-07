# Gestion École — frontend

Répondre en français. Appliquer les instructions de `AGENTS.md`.

## Références obligatoires
Avant chaque demande, consulter les sections pertinentes de :
- `/Users/franckyaj/developpement/gestion-ecole/README.md`
- `/Users/franckyaj/developpement/gestion-ecole/swagger.yaml`
- `/Users/franckyaj/developpement/gestion-ecole/doc-api.md`
Si ces chemins sont absents, signaler la limite et demander leur emplacement si nécessaire ; ne pas inventer de contrat API. `GESTION_ECOLE_DOCS_DIR` peut indiquer leur emplacement sur une autre machine.

## Stack et organisation
Angular **20.3**, composants standalone, TypeScript strict, RxJS 7, Tailwind CSS 4, Jasmine/Karma. Respecter les versions de `package.json`.
- `src/app/components/<domaine>/<fonction>/` : fichiers `.component.ts`, `.html`, `.css`, `.spec.ts` regroupés.
- `src/app/models/<domaine>/` : modèles et DTO typés.
- `src/app/service/<domaine>-service/` : services HTTP et leurs tests.
- `src/app/core/` : authentification, guards, interceptors, permissions et licences.
- `src/app/shared/` : UI et utilitaires réutilisables ; examiner l'existant avant création.
- `src/styles.css` : Tailwind, classes communes de formulaires, palette et typographie.

## Travail attendu
Examiner `git status` avant modification et préserver les travaux existants. Limiter le diff au besoin demandé.
Conserver le contexte établissement/année, les permissions explicites et les règles de licence. Les contrôles UI ne remplacent jamais le serveur.
Ne pas charger tout Swagger ou tout le dépôt dans le contexte : rechercher puis lire les sections utiles.
Après implémentation, exécuter les tests unitaires pertinents et le build. Distinguer les échecs préexistants des régressions sans les supposer.
Si un serveur est lancé, vérifier le chargement et la console navigateur, puis arrêter uniquement le processus lancé pour cette tâche, même en cas d'échec.
Rapporter les changements, vérifications réelles et limites. Ne jamais déclarer une vérification non exécutée.

## Commandes
Prérequis CLI : Node >=20.19 dans la branche 20 ou >=22.12 dans la branche 22. Vérifier `node --version` avant les commandes Angular ; utiliser une version compatible déjà installée.
- `npm run build`
- `npm test -- --watch=false --browsers=ChromeHeadless`
- `npm test -- --watch=false --browsers=ChromeHeadless --include='src/app/chemin/fichier.spec.ts'`
- `node --test .claude/hooks/*.test.cjs` : tests des hooks.

## Capacités Claude Code
Skills locaux : `/angular-best-practices`, `/angular-developer`, `/frontend-design`, `/api-contract`, `/verify-front`.
Sous-agents : `front-architect`, `api-reviewer`, `ui-reviewer`, `test-reviewer` ; déléguer une question ciblée et transmettre contexte, périmètre et résultat attendu. Relire leurs conclusions avant intégration.
Voir `.claude/README.md` pour l'utilisation et les limites des hooks.
