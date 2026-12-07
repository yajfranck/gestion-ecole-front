---
paths:
  - "src/app/service/**/*.ts"
  - "src/app/models/**/*.ts"
  - "src/app/core/**/*.ts"
  - "src/app/components/**/*.ts"
  - "src/app/shared/**/*.ts"
---

# Contrat et périmètre
Vérifier méthode, route, payload, pagination, réponses et permission dans Swagger et doc-api avant de modifier un appel.
Utiliser `environment.apiUrl` et `HttpClient`. Ne pas coder de secrets ou de jetons dans les sources ou les logs.
Distinguer ressources établissement et ressources annuelles : transmettre `academicYearId` uniquement lorsque le contrat le requiert. Réinitialiser les données dépendantes lors d'un changement de contexte ; empêcher les réponses obsolètes de repeupler l'ancien périmètre.
Examiner `WorkspaceContextService`, `WorkspaceAccessService`, `feature-permissions.ts`, `api-permissions.ts`, guards, interceptors et directive de permission. Ne pas accorder de droits implicitement à ADMIN ou déduire un droit de lecture d'un droit d'écriture.
Respecter licences et onboarding, traiter 401/403/404 et les erreurs métier sans masquer un refus serveur. Distinguer frais scolaires et abonnement SaaS ; préserver montants, devises et contexte historique.
