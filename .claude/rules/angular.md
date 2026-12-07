---
paths:
  - "src/app/**/*.ts"
---

# Angular et packaging
Utiliser les composants standalone, `inject`, les signals pour l'état local et `computed` pour les valeurs dérivées selon les conventions voisines. Préférer `@if` et `@for` avec un suivi stable.
Séparer appels HTTP, présentation et modèles. Éviter `any`, les subscriptions imbriquées et les effets de bord dans les templates. Libérer les subscriptions longues avec les mécanismes Angular adaptés.
Garder les quatre fichiers des nouveaux composants ensemble ; conserver les conventions existantes sans migration globale. Factoriser les comportements réellement réutilisés dans `shared`.
