import { Component, input } from '@angular/core';

/**
 * Logo de l'application : une toque de diplômé au-dessus d'un livre ouvert. Décoratif, il accompagne
 * toujours le nom « Gestion École ». Le même dessin sert d'icône d'onglet dans `public/favicon.svg`.
 */
@Component({
  selector: 'app-logo',
  templateUrl: './app-logo.component.html',
  styleUrl: './app-logo.component.css',
  host: { '[class.is-inverted]': 'inverted()' }
})
export class AppLogoComponent {
  /** Tuile blanche, pour un fond sombre ou une photo. */
  readonly inverted = input(false);
}
