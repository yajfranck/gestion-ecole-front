---
name: verify-front
description: Valider une modification frontend par tests Jasmine Karma, build Angular et contrôle navigateur lorsque nécessaire.
---

# verify-front

Périmètre : $ARGUMENTS
1. Examiner le diff et identifier les tests touchés et les comportements à couvrir.
2. Lancer `npm test -- --watch=false --browsers=ChromeHeadless --include='src/app/chemin/fichier.spec.ts'` en remplaçant le chemin réel ; utiliser plusieurs --include si nécessaire.
3. Pour un changement transverse, lancer la suite complète `npm test -- --watch=false --browsers=ChromeHeadless`.
4. Lancer `npm run build`. Ne pas installer de dépendance ou modifier les budgets pour contourner une erreur.
5. Si une vue doit être vérifiée, lancer `npm start -- --host 127.0.0.1` sur un port libre et conserver l'identifiant du processus. Ouvrir l'application, vérifier chargement et console navigateur avec l'outil disponible. Un curl seul est insuffisant. Arrêter ce processus dans tous les cas.
6. Rapporter commandes, résultats, erreurs et limites. En l'absence de Chrome ou d'outil navigateur, préciser ce qui n'a pas été vérifié.
