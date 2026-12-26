---
name: frontend-design
description: Créer ou améliorer une vue responsive, formulaire, tableau ou modale en conservant le thème Tailwind et les composants partagés Gestion École.
---

# frontend-design

Vue : $ARGUMENTS
1. Examiner `src/styles.css`, le layout et une page voisine avant de dessiner.
2. Identifier les composants de `shared` réutilisables. Garder le système « Cahier » de `src/styles.css` : Hanken Grotesk, Bricolage Grotesque pour les titres et les jetons de couleur, sans couleur en dur.
3. Prévoir mobile et desktop, tableaux longs, états vide/chargement/erreur, permissions et actions désactivées pendant enregistrement.
4. Utiliser Tailwind et les classes communes ; factoriser si plusieurs vues partagent le même comportement.
5. Vérifier labels, navigation clavier, focus des dialogues et contrastes. Tester les comportements, puis vérifier visuellement si un navigateur est disponible.
6. Si un serveur a été lancé, l'arrêter après la vérification ; signaler toute vérification navigateur impossible.
