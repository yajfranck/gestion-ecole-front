---
paths:
  - "src/app/**/*.html"
  - "src/app/**/*.css"
  - "src/styles.css"
---

# Cohérence et accessibilité
Utiliser Tailwind et les classes communes de `src/styles.css`. Conserver le système « Cahier » défini dans `src/styles.css` (texte Hanken Grotesk, titres Bricolage Grotesque, encre bleue `brand`, ligne rouge `margin` réservée à la marge et au repère actif), les boutons, espacements et modales du projet.
Réutiliser `shared/form-modal`, `dialog`, `confirmation-dialog`, `form-rows`, `creation-panel`, `table-actions`, `toast`, `stepper` et `option-card` lorsque pertinents.
Prévoir chargement, vide, erreur et succès ; empêcher les doubles soumissions. Conserver le brouillon et la protection des changements non enregistrés.
Associer les labels aux champs ; prévoir clavier, focus visible, retour du focus après fermeture, noms accessibles et affichage mobile sans débordement. Ne pas introduire un autre framework CSS.
