import { registerLocaleData } from '@angular/common';
import localeEn from '@angular/common/locales/en-GB';
import localeFr from '@angular/common/locales/fr';
import { EnvironmentProviders, inject, LOCALE_ID, makeEnvironmentProviders, provideAppInitializer, Renderer2, RendererFactory2 } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { LANGUAGE } from './language';
import { createTranslator } from './translator';

/** Attributs lus par l'utilisateur ou son lecteur d'écran. */
const ATTRIBUTES = new Set(['title', 'placeholder', 'alt', 'aria-label', 'aria-description', 'aria-roledescription']);

/** Traduit ce que ce moteur écrit dans la page ; les valeurs des champs ne passent jamais ici. */
export function translateRenderer(renderer: Renderer2, translate: (text: string) => string): void {
  const createText = renderer.createText.bind(renderer);
  const setValue = renderer.setValue.bind(renderer);
  const setAttribute = renderer.setAttribute.bind(renderer);
  const setProperty = renderer.setProperty.bind(renderer);
  renderer.createText = value => createText(translate(value));
  renderer.setValue = (node: Node, value) => {
    const translated = translate(value);
    // `translate="no"` protège les textes écrits par les utilisateurs, qui peuvent ressembler à un libellé.
    setValue(node, translated !== value && node.parentElement?.closest('[translate=no]') ? value : translated);
  };
  renderer.setAttribute = (element, name, value, namespace) => setAttribute(element, name, ATTRIBUTES.has(name) ? translate(value) : value, namespace);
  renderer.setProperty = (element, name, value: unknown) => setProperty(element, name, ATTRIBUTES.has(name) && typeof value === 'string' ? translate(value) : value);
}

async function translateApplication(): Promise<void> {
  if (LANGUAGE === 'fr') return;
  const [factory, title] = [inject(RendererFactory2), inject(Title)];
  let translate: (text: string) => string;
  try { translate = createTranslator((await import('./en')).default); }
  catch { return; /* Dictionnaire injoignable : l'application s'ouvre en français. */ }
  document.documentElement.lang = LANGUAGE;
  const createRenderer = factory.createRenderer.bind(factory);
  const translated = new WeakSet<Renderer2>();
  factory.createRenderer = (host, type) => {
    const renderer = createRenderer(host, type);
    if (!translated.has(renderer)) { translated.add(renderer); translateRenderer(renderer, translate); }
    return renderer;
  };
  const setTitle = title.setTitle.bind(title);
  title.setTitle = value => setTitle(value.split(' | ').map(translate).join(' | '));
}

/** Français par défaut ; anglais si l'utilisateur l'a choisi, sans rien coûter aux autres. */
export function provideLanguage(): EnvironmentProviders {
  registerLocaleData(localeFr);
  registerLocaleData(localeEn);
  return makeEnvironmentProviders([{ provide: LOCALE_ID, useValue: LANGUAGE === 'en' ? 'en-GB' : 'fr' }, provideAppInitializer(translateApplication)]);
}
