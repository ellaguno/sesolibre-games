/**
 * Créditos del material de terceros. CC BY-SA y la licencia gratuita de Freepik
 * EXIGEN atribución; Pixabay no la exige pero se agradece. Si se agrega material
 * de terceros, va aquí (y se muestra en Ajustes → Créditos y licencias).
 */
export interface Credit {
  /** Qué es (es / en). */
  what: { es: string; en: string };
  author: string;
  license: string;
  url: string;
  licenseUrl?: string;
  /** Nota sobre cambios hechos al original (lo pide CC BY-SA). */
  changes?: { es: string; en: string };
}

export const CREDITS: Credit[] = [
  {
    what: { es: 'Figures · animales (mapache, zorro, catarina, oso, búho)', en: 'Figures · animals (raccoon, fox, ladybug, bear, owl)' },
    author: 'Freepik',
    license: 'Licencia gratuita de Freepik / Freepik free license',
    url: 'https://www.freepik.es/vector-gratis/paquete-dibujos-animales_762718.htm',
  },
  {
    what: { es: 'Figures · números 1 a 4', en: 'Figures · numbers 1 to 4' },
    author: 'Jaquelin Lassen (Pixabay)',
    license: 'Licencia de contenido de Pixabay / Pixabay Content License',
    url: 'https://pixabay.com/users/jackielin1-19315469/',
    licenseUrl: 'https://pixabay.com/service/license-summary/',
  },
  {
    what: { es: 'Figures · letras A a D', en: 'Figures · letters A to D' },
    author: 'Suxu (Pixabay)',
    license: 'Licencia de contenido de Pixabay / Pixabay Content License',
    url: 'https://pixabay.com/users/suxu-269261/',
    licenseUrl: 'https://pixabay.com/service/license-summary/',
  },
  {
    what: { es: 'Figures · katakana (cuatro caracteres)', en: 'Figures · katakana (four characters)' },
    author: 'Pmx, Wikimedia Commons («Katakana origine.svg»)',
    license: 'CC BY-SA 3.0',
    url: 'https://commons.wikimedia.org/wiki/File:Katakana_origine.svg',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
    changes: {
      es: 'Se recortaron caracteres sueltos del original. Esos recortes se comparten con la misma licencia.',
      en: 'Individual characters were cropped from the original. Those crops are shared under the same license.',
    },
  },
];
