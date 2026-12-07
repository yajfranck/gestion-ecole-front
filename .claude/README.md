# Configuration Claude Code du frontend

## Organisation
| Emplacement | Rôle |
| --- | --- |
| `../CLAUDE.md` | Contexte court, références, conventions et commandes |
| `rules/` | Règles Angular, UI, API/sécurité et validation, ciblées par chemins |
| `skills/` | Procédures réutilisables invoquées par `/nom-du-skill` |
| `agents/` | Quatre sous-agents de revue en lecture seule |
| `settings.json` | Hooks partagés, sans élargissement des permissions |
| `hooks/` | Scripts Node sans dépendance externe et tests |
| `settings.local.json` | Réglages personnels existants, conservés et ignorés par Git |

## Utilisation
Lancer Claude Code à la racine du dépôt. Vérifier les skills disponibles et `/agents`, puis `/hooks` pour les hooks. Une nouvelle session permet de prendre en compte la configuration ajoutée.

Exemples :
- `/angular-developer Ajouter un filtre à la liste des élèves`
- `/api-contract Vérifier la pagination des élèves`
- `/frontend-design Harmoniser le formulaire du personnel`
- `/angular-best-practices Revoir le composant d'inscription`
- `/verify-front Valider les changements sur les frais scolaires`
- « Utilise api-reviewer pour examiner les permissions de ce diff. »

Les skills peuvent être sélectionnés automatiquement selon leur description. Les agents sont des spécialistes de revue en lecture seule ; le développeur principal conserve l'implémentation et la vérification. Les sous-agents doivent relire les règles utiles : ils ne doivent pas supposer hériter de tout le contexte du parent.

## Hooks et limites
`SessionStart` rappelle le contexte et signale les documents backend absents, sans charger leur contenu. Sur une autre machine, définir `GESTION_ECOLE_DOCS_DIR` vers le dossier contenant README.md, swagger.yaml et doc-api.md.
`PostToolUse` après `Edit` ou `Write` rappelle les vérifications si un fichier TS/HTML/CSS sous `src` est modifié. Il ignore les chemins extérieurs et les entrées invalides.
Ces hooks n'écrivent pas de fichiers, ne lancent ni build ni serveur et ne constituent pas une validation automatique. Les modifications via Bash ou outils MCP ne déclenchent pas ce rappel ; les règles de validation restent applicables.
Les réglages locaux et personnels de Claude peuvent influer sur le comportement effectif. Les hooks requièrent Node dans le PATH.

## Vérifications de configuration
`node --test .claude/hooks/*.test.cjs`
`node .claude/hooks/project-context.cjs`

Aucune dépendance Angular ajoutée. Les contrôles de configuration ne remplacent pas les tests unitaires applicatifs ni une vérification navigateur.

## Références officielles
- https://code.claude.com/docs/en/memory
- https://code.claude.com/docs/en/skills
- https://code.claude.com/docs/en/sub-agents
- https://code.claude.com/docs/en/hooks
