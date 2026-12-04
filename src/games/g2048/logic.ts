/**
 * 2048: lógica pura (sin React), implementación propia de las reglas clásicas.
 *
 * Tablero N×N de fichas con id estable (para animar su desplazamiento). Un
 * movimiento desliza todas las fichas hacia un lado; dos fichas iguales que
 * chocan se combinan en una del doble (cada ficha se combina como máximo una
 * vez por movimiento) y su valor suma a la puntuación. Si algo se movió, aparece
 * una ficha nueva (2 con 90 % de probabilidad, 4 con 10 %) en una casilla libre.
 */

export type Dir = 'up' | 'down' | 'left' | 'right';

export interface Tile {
  id: number;
  value: number;
  r: number;
  c: number;
  /** Nació en este turno (animación de aparición). */
  isNew?: boolean;
  /** Resultado de una combinación en este turno (animación de rebote). */
  merged?: boolean;
}

export interface GameState {
  size: number;
  tiles: Tile[];
  score: number;
  /** Ya se alcanzó 2048 (el aviso se muestra una sola vez). */
  won: boolean;
  /** El jugador eligió seguir después de llegar a 2048. */
  keepPlaying: boolean;
  nextId: number;
}

export const WIN_VALUE = 2048;

export type Rng = () => number;

function emptyCells(state: GameState): { r: number; c: number }[] {
  const taken = new Set(state.tiles.map((t) => t.r * state.size + t.c));
  const out: { r: number; c: number }[] = [];
  for (let r = 0; r < state.size; r++) {
    for (let c = 0; c < state.size; c++) if (!taken.has(r * state.size + c)) out.push({ r, c });
  }
  return out;
}

/** Agrega una ficha nueva en una casilla libre al azar (si hay). */
export function spawn(state: GameState, rng: Rng = Math.random): GameState {
  const cells = emptyCells(state);
  if (cells.length === 0) return state;
  const cell = cells[Math.floor(rng() * cells.length)];
  const value = rng() < 0.9 ? 2 : 4;
  return {
    ...state,
    tiles: [...state.tiles, { id: state.nextId, value, r: cell.r, c: cell.c, isNew: true }],
    nextId: state.nextId + 1,
  };
}

/** Partida nueva: tablero vacío con dos fichas. */
export function newGame(size = 4, rng: Rng = Math.random): GameState {
  let state: GameState = { size, tiles: [], score: 0, won: false, keepPlaying: false, nextId: 1 };
  state = spawn(state, rng);
  state = spawn(state, rng);
  return state;
}

export interface MoveResult {
  state: GameState;
  moved: boolean;
  /** Puntos ganados en este movimiento (suma de las combinaciones). */
  gained: number;
  /** Valores de las fichas creadas por combinación (para sonido/efectos). */
  merges: number[];
  /** Fichas que se combinaron, ya en su casilla de destino: la interfaz las
   *  muestra deslizándose un instante antes de que aparezca la ficha nueva. */
  ghosts: Tile[];
}

/**
 * Aplica un movimiento. Si nada se mueve, devuelve el mismo estado con
 * `moved: false` (y no aparece ficha nueva).
 */
export function move(state: GameState, dir: Dir, rng: Rng = Math.random): MoveResult {
  const n = state.size;
  const grid: (Tile | null)[][] = Array.from({ length: n }, () => Array<Tile | null>(n).fill(null));
  for (const t of state.tiles) grid[t.r][t.c] = { ...t, isNew: false, merged: false };

  // Cada «línea» es una fila o columna ordenada desde el lado hacia el que se mueve.
  const lines: { r: number; c: number }[][] = [];
  for (let i = 0; i < n; i++) {
    const line: { r: number; c: number }[] = [];
    for (let j = 0; j < n; j++) {
      if (dir === 'left') line.push({ r: i, c: j });
      else if (dir === 'right') line.push({ r: i, c: n - 1 - j });
      else if (dir === 'up') line.push({ r: j, c: i });
      else line.push({ r: n - 1 - j, c: i });
    }
    lines.push(line);
  }

  const out: Tile[] = [];
  let moved = false;
  let gained = 0;
  const merges: number[] = [];
  const ghosts: Tile[] = [];
  let nextId = state.nextId;

  for (const line of lines) {
    const tiles = line.map((p) => grid[p.r][p.c]).filter((t): t is Tile => t !== null);
    let target = 0;
    for (let k = 0; k < tiles.length; k++) {
      const t = tiles[k];
      const next = tiles[k + 1];
      const pos = line[target];
      if (next && next.value === t.value) {
        const value = t.value * 2;
        out.push({ id: nextId++, value, r: pos.r, c: pos.c, merged: true });
        ghosts.push({ ...t, r: pos.r, c: pos.c }, { ...next, r: pos.r, c: pos.c });
        gained += value;
        merges.push(value);
        moved = true;
        k++; // la siguiente ya se combinó
      } else {
        if (t.r !== pos.r || t.c !== pos.c) moved = true;
        out.push({ ...t, r: pos.r, c: pos.c });
      }
      target++;
    }
  }

  if (!moved) return { state, moved: false, gained: 0, merges: [], ghosts: [] };

  let next: GameState = {
    ...state,
    tiles: out,
    score: state.score + gained,
    won: state.won || merges.some((v) => v >= WIN_VALUE),
    nextId,
  };
  next = spawn(next, rng);
  return { state: next, moved: true, gained, merges, ghosts };
}

/** ¿Queda algún movimiento posible? */
export function canMove(state: GameState): boolean {
  const n = state.size;
  if (state.tiles.length < n * n) return true;
  const at = new Map(state.tiles.map((t) => [t.r * n + t.c, t.value]));
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const v = at.get(r * n + c);
      if (c + 1 < n && at.get(r * n + c + 1) === v) return true;
      if (r + 1 < n && at.get((r + 1) * n + c) === v) return true;
    }
  }
  return false;
}

/** Valor de la ficha más alta del tablero. */
export function maxTile(state: GameState): number {
  return state.tiles.reduce((m, t) => Math.max(m, t.value), 0);
}

/** Tablero como matriz de valores (0 = vacía); útil para pruebas. */
export function toMatrix(state: GameState): number[][] {
  const m = Array.from({ length: state.size }, () => Array<number>(state.size).fill(0));
  for (const t of state.tiles) m[t.r][t.c] = t.value;
  return m;
}

/** Estado a partir de una matriz de valores (pruebas y guardados antiguos). */
export function fromMatrix(m: number[][], score = 0): GameState {
  const tiles: Tile[] = [];
  let id = 1;
  m.forEach((row, r) => row.forEach((value, c) => value && tiles.push({ id: id++, value, r, c })));
  return { size: m.length, tiles, score, won: false, keepPlaying: false, nextId: id };
}
