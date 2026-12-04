// Conjuntos de figuras. Cada SVG se importa como URL (Vite) y se usa como
// `src` de un <img>. Las claves son estables: son los valores "tipo" de celda.
import DiamanteSVG from './assets/diamante.svg';
import CorazonSVG from './assets/corazon.svg';
import EsmeraldaSVG from './assets/esmeralda.svg';
import RosaSVG from './assets/rosa.svg';
import AguamarinaSVG from './assets/aguamarina.svg';

import RabbitSVG from './assets/mapache.svg';
import DogSVG from './assets/zorro.svg';
import DolphinSVG from './assets/catarina.svg';
import BirdSVG from './assets/oso.svg';
import OwlSVG from './assets/buho.svg';

import UnoSVG from './assets/uno.svg';
import DosSVG from './assets/dos.svg';
import TresSVG from './assets/tres.svg';
import CuatroSVG from './assets/cuatro.svg';
import CincoSVG from './assets/cinco.svg';

import ASVG from './assets/A.svg';
import BSVG from './assets/B.svg';
import CSVG from './assets/C.svg';
import DSVG from './assets/D.svg';
import ESVG from './assets/E.svg';

import zeroSVG from './assets/zero.svg';
import oneSVG from './assets/one.svg';
import psiSVG from './assets/psi.svg';
import phiSVG from './assets/phi.svg';
import muSVG from './assets/mu.svg';

export type FigureType = 'gems' | 'matrix' | 'letters' | 'numbers' | 'animals';

// Cinco figuras por set: con cuatro, casi cualquier relleno formaba líneas solo
// y el juego «se jugaba solo» (cascadas que el jugador no provocó).
export const figureTypes: Record<FigureType, Record<string, string>> = {
  gems: {
    diamante: DiamanteSVG,
    corazon: CorazonSVG,
    esmeralda: EsmeraldaSVG,
    rosa: RosaSVG,
    aguamarina: AguamarinaSVG,
  },
  matrix: { zero: zeroSVG, one: oneSVG, phi: phiSVG, psi: psiSVG, mu: muSVG },
  letters: { A: ASVG, B: BSVG, C: CSVG, D: DSVG, E: ESVG },
  numbers: { one: UnoSVG, two: DosSVG, three: TresSVG, four: CuatroSVG, five: CincoSVG },
  animals: { rabbit: RabbitSVG, dog: DogSVG, dolphin: DolphinSVG, bird: BirdSVG, owl: OwlSVG },
};

export const FIGURE_SET_OPTIONS: { value: FigureType; label: string }[] = [
  { value: 'animals', label: 'Animales' },
  { value: 'gems', label: 'Gemas' },
  { value: 'matrix', label: 'Katakana' },
  { value: 'letters', label: 'Letras' },
  { value: 'numbers', label: 'Números' },
];
