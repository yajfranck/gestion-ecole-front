---
name: angular-developer
description: Implémenter ou corriger une fonctionnalité frontend Gestion École avec composants Angular 20, services typés et tests unitaires.
---

# angular-developer

Demande : $ARGUMENTS
1. Lire `CLAUDE.md` et la documentation métier/API ; examiner git status et une fonctionnalité voisine.
2. Définir critères d'acceptation, contexte établissement/année et autorisations nécessaires.
3. Vérifier le contrat avec `/api-contract` si HTTP est concerné.
4. Implémenter les modèles dans `models/<domaine>`, les services dans `service/<domaine>-service` et les vues dans `components/<domaine>/<fonction>` avec leurs quatre fichiers.
5. Réutiliser les composants partagés et appliquer `/frontend-design` si une vue change.
6. Couvrir les comportements modifiés avec Jasmine ; exécuter `/verify-front` et fournir un bilan factuel.
