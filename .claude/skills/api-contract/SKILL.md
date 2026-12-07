---
name: api-contract
description: Vérifier ou intégrer un endpoint backend dans les services Angular avec contrat OpenAPI, DTO, pagination, permissions et contexte scolaire.
---

# api-contract

Endpoint ou besoin : $ARGUMENTS
1. Consulter README.md, swagger.yaml et doc-api.md du backend indiqué dans `CLAUDE.md` (ou `GESTION_ECOLE_DOCS_DIR`). Rechercher le domaine et lire les schémas référencés.
2. Produire un relevé méthode/route/DTO/réponse/pagination/permission/licence/périmètre, avec références exactes. Signaler les contradictions entre documents et implémentation.
3. Comparer avec le service, les modèles et les mappings de permissions existants. Ne pas inventer un endpoint manquant.
4. Si implémentation demandée, utiliser HttpClient et environment.apiUrl, préserver les interceptors et l'isolation établissement/année.
5. Tester requêtes, erreurs et pagination. Tester les changements de contexte si la vue conserve des données.
