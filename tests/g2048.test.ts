import { describe, it, expect } from 'vitest';
import { canMove, fromMatrix, maxTile, move, newGame, toMatrix, WIN_VALUE } from '../src/games/g2048/logic';

// rng fija: 0.0 => primera casilla libre y ficha 2.
const zero = () => 0;
/** Matriz tras mover, sin la ficha que aparece al final (se quita la nueva). */
function after(m: number[][], dir: 'up' | 'down' | 'left' | 'right') {
  const res = move(fromMatrix(m), dir, zero);
  const tiles = res.state.tiles.filter((t) => !t.isNew);
  return { res, matrix: toMatrix({ ...res.state, tiles }) };
}

describe('2048: movimientos', () => {
  it('desliza y combina hacia la izquierda', () => {
    const { matrix, res } = after(
      [
        [2, 2, 0, 0],
        [0, 4, 0, 4],
        [2, 0, 2, 2],
        [0, 0, 0, 8],
      ],
      'left',
    );
    expect(matrix).toEqual([
      [4, 0, 0, 0],
      [8, 0, 0, 0],
      [4, 2, 0, 0],
      [8, 0, 0, 0],
    ]);
    expect(res.gained).toBe(4 + 8 + 4);
    expect(res.state.score).toBe(16);
  });

  it('cada ficha se combina una sola vez por movimiento', () => {
    expect(after([[2, 2, 2, 2], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], 'left').matrix[0]).toEqual([4, 4, 0, 0]);
    expect(after([[4, 4, 8, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], 'left').matrix[0]).toEqual([8, 8, 0, 0]);
    expect(after([[2, 2, 2, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], 'right').matrix[0]).toEqual([0, 0, 2, 4]);
  });

  it('mueve en columnas (arriba y abajo)', () => {
    const m = [
      [2, 0, 0, 0],
      [2, 0, 0, 0],
      [4, 0, 0, 0],
      [4, 0, 0, 0],
    ];
    expect(after(m, 'up').matrix.map((r) => r[0])).toEqual([4, 8, 0, 0]);
    expect(after(m, 'down').matrix.map((r) => r[0])).toEqual([0, 0, 4, 8]);
  });

  it('si nada se mueve no aparece ficha nueva', () => {
    const s = fromMatrix([[2, 4, 8, 16], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
    const res = move(s, 'up', zero);
    expect(res.moved).toBe(false);
    expect(res.state).toBe(s);
  });

  it('tras moverse aparece exactamente una ficha nueva', () => {
    const res = move(fromMatrix([[0, 0, 0, 2], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]), 'left', zero);
    expect(res.state.tiles.filter((t) => t.isNew)).toHaveLength(1);
    expect(res.state.tiles).toHaveLength(2);
  });

  it('las fichas combinadas quedan como «fantasmas» en su destino', () => {
    const res = move(fromMatrix([[0, 2, 0, 2], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]), 'left', zero);
    expect(res.ghosts.map((g) => [g.r, g.c, g.value])).toEqual([
      [0, 0, 2],
      [0, 0, 2],
    ]);
  });
});

describe('2048: fin y victoria', () => {
  it('detecta cuando no quedan movimientos', () => {
    const lleno = fromMatrix([
      [2, 4, 2, 4],
      [4, 2, 4, 2],
      [2, 4, 2, 4],
      [4, 2, 4, 2],
    ]);
    expect(canMove(lleno)).toBe(false);
    const conPar = fromMatrix([
      [2, 4, 2, 4],
      [4, 2, 4, 2],
      [2, 4, 2, 4],
      [4, 2, 4, 4],
    ]);
    expect(canMove(conPar)).toBe(true);
  });

  it('marca la victoria al formar 2048', () => {
    const res = move(fromMatrix([[1024, 1024, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]), 'left', zero);
    expect(res.state.won).toBe(true);
    expect(maxTile(res.state)).toBe(WIN_VALUE);
  });

  it('una partida nueva empieza con dos fichas', () => {
    const s = newGame(4, () => 0.5);
    expect(s.tiles).toHaveLength(2);
    expect(s.score).toBe(0);
  });
});
