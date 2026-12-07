---
paths:
  - "src/**/*.spec.ts"
  - "src/app/**/*.ts"
---

# Vérification
Écrire des tests Jasmine orientés comportement : succès, erreurs, validation et non-régression. Pour HTTP, utiliser les outils de test Angular et vérifier URL, méthode, paramètres et payload.
Tester les permissions absentes, changements d'établissement/année, listes vides et pagination lorsque concernés. Réutiliser `src/app/testing` si adapté.
Exécuter les specs touchées sans watch, puis le build ; étendre aux tests de guards/interceptors pour une modification transverse. Ne pas modifier les budgets ni désactiver des tests pour masquer un échec.
Le build seul ne prouve pas le chargement navigateur ni l'absence d'erreurs dans sa console.
