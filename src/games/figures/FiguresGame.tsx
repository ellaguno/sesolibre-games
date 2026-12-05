import { useCallback, useEffect, useRef, useState } from 'react';
import './figures.css';
import logo from './assets/gemas3.webp';
import Gem from './Gem';
import { FIGURE_SET_OPTIONS, figureTypes, type FigureType } from './figures';
import {
  BOARD_SIZE,
  TOTAL_MOVES,
  createBoard,
  areAdjacent,
  swap,
  findMatches,
  removeMatches,
  placePrizes,
  resolveStep,
  fillEmptySpaces,
  hasValidMove,
  reshuffle,
  comboSwap,
  findHintMove,
  type Board,
  type ResolveStep,
  type Detonation,
  type Pos,
  type Power,
  type SpawnedCell,
} from './board';
import { scoreKey, type GameProps } from '../../core/registry';
import { ScoreService } from '../../core/ScoreService';
import { useGameSave } from '../../core/saves';
import { storage } from '../../core/storage';

// Puntuación ya enviada al salir a mitad de partida (la partida se conserva
// para continuarla): al volver solo se reenvía si la mejora.
const REPORTED_KEY = 'figures:reported';
// Último juego de figuras con el que se jugó (animales, gemas…): se usa por
// defecto en la siguiente partida. Se guarda al empezar una partida, así siempre
// coincide con el de la partida guardada.
const SET_KEY = 'figures:set';
import { AudioService } from '../../core/AudioService';
import { useT, type TFn } from '../../core/i18n';
import Button from '../../ui/Button';
import HelpButton from '../../ui/HelpButton';

// Ágil: cada paso de cascada tardaba 1 s (0.5 + 0.5) y se pasaba más tiempo
// esperando que jugando.
const MATCH_ANIM_MS = 260; // sincronizado con los keyframes de figures.css
const INVALID_REVERT_MS = 250;
// Pista: si pasan estos segundos sin jugar, se sugiere una jugada.
const HINT_DELAY_MS = 6000;
// Puntos extra por ganar un premio y por hacerlo estallar (además de contar
// cada ficha eliminada, que ya recompensa la explosión en sí).
const PRIZE_BONUS = 10;
const BLAST_BONUS = 15;

interface DragState {
  row: number;
  col: number;
  sx: number;
  sy: number;
  dx: number;
  dy: number;
  dir: Pos | null; // dirección dominante (un paso)
}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

interface Config {
  limitedMoves: boolean;
  verticalMovement: boolean;
  figureType: FigureType;
}

// Partida guardada (continuar al volver). v2: las celdas pasaron de ser el
// nombre de la figura a un objeto {t, p} que puede llevar premio, así que los
// guardados v1 ya no se pueden leer (el hook los descarta solo).
interface FiguresSave {
  v: 2;
  board: Board;
  score: number;
  movesLeft: number;
  config: Config;
}

export default function FiguresGame({ onScore, onExit }: GameProps) {
  const t = useT();
  const [board, setBoard] = useState<Board>([]);
  const [selected, setSelected] = useState<Pos | null>(null);
  const [score, setScore] = useState(0);
  const [destroyingGems, setDestroyingGems] = useState<Pos[]>([]);
  const [blasts, setBlasts] = useState<Detonation[]>([]);
  const [newGems, setNewGems] = useState<SpawnedCell[]>([]);
  const [movesLeft, setMovesLeft] = useState(TOTAL_MOVES);
  const [gameOver, setGameOver] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  // Se juega directo; las opciones quedan detrás de un botón.
  const [showConfig, setShowConfig] = useState(false);
  // Jugada sugerida tras un rato sin jugar.
  const [hint, setHint] = useState<[Pos, Pos] | null>(null);
  // Aviso de combo (cascadas encadenadas): «¡Combo ×n!».
  const [combo, setCombo] = useState<{ n: number; key: number } | null>(null);
  const [reshuffled, setReshuffled] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  // Celda con el foco de teclado (tabulación itinerante en el tablero).
  const [focusPos, setFocusPos] = useState<Pos>({ row: 0, col: 0 });
  const [best, setBest] = useState(0);
  const [config, setConfig] = useState<Config>({
    limitedMoves: true,
    verticalMovement: true,
    figureType: 'animals',
  });

  // Modalidad (récord y tabla en línea propios): 20 jugadas o sin límite.
  const mode = config.limitedMoves ? 'limited' : 'free';
  const modeRef = useRef(mode);
  modeRef.current = mode;

  // Refs para que la cascada asíncrona lea valores frescos, no del closure.
  const movesLeftRef = useRef(TOTAL_MOVES);
  const scoreRef = useRef(0);
  const submittedRef = useRef(false);
  const reportedRef = useRef(0);
  // Temporizadores de la cascada (para cancelarlos al salir o reiniciar) y
  // bandera de montaje: ningún temporizador rezagado debe tocar el estado ni
  // enviar puntuación tras desmontar.
  const timersRef = useRef(new Set<ReturnType<typeof setTimeout>>());
  const mountedRef = useRef(false);
  const onScoreRef = useRef(onScore);
  onScoreRef.current = onScore;

  const later = useCallback((fn: () => void, ms: number) => {
    const id = setTimeout(() => {
      timersRef.current.delete(id);
      if (mountedRef.current) fn();
    }, ms);
    timersRef.current.add(id);
  }, []);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) clearTimeout(id);
    timersRef.current.clear();
  }, []);

  // Envía la puntuación de la partida en curso una sola vez (si hay algo que
  // enviar). Lo usan el fin de partida, "Terminar", reiniciar desde Opciones y
  // salir a mitad de partida.
  const submitOnce = useCallback(() => {
    const final = scoreRef.current;
    if (submittedRef.current || final <= 0 || final <= reportedRef.current) return false;
    submittedRef.current = true;
    onScoreRef.current(final, { difficulty: modeRef.current });
    return true;
  }, []);

  // Mejor marca de la modalidad elegida (o la antigua, de antes de separarlas).
  useEffect(() => {
    let alive = true;
    void ScoreService.getBest(scoreKey('figures', mode))
      .then((b) => b ?? ScoreService.getBest('figures'))
      .then((b) => alive && setBest(b?.value ?? 0));
    return () => {
      alive = false;
    };
  }, [mode]);

  // Al desmontar (botón ←, atrás de Android, navegación): cancelar la cascada
  // y guardar la puntuación si la partida quedó a medias. En el doble montaje
  // de StrictMode la puntuación aún es 0, así que no se envía nada.
  useEffect(() => {
    mountedRef.current = true;
    const timers = timersRef.current;
    return () => {
      mountedRef.current = false;
      for (const id of timers) clearTimeout(id);
      timers.clear();
      if (submitOnce()) void storage.set(REPORTED_KEY, scoreRef.current);
    };
  }, [submitOnce]);

  // Conservar la partida al salir al menú o al perder el foco la app. Durante
  // las cascadas (isProcessing) no se guarda: el tablero está a medio resolver.
  // Recuperar el último juego de figuras antes de repartir el primer tablero.
  const [setReady, setSetReady] = useState(false);
  useEffect(() => {
    let alive = true;
    void storage.get<FigureType>(SET_KEY).then((v) => {
      if (!alive) return;
      if (v && v in figureTypes) setConfig((c) => ({ ...c, figureType: v }));
      setSetReady(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  const hydrated = useGameSave<FiguresSave>(
    'figures',
    2,
    () => {
      if (gameOver) return null;
      if (showConfig || isProcessing || board.length === 0) return undefined;
      return { v: 2, board, score, movesLeft, config };
    },
    (s) => {
      // La gravedad lateral (opción «Dirección») ya no existe: siempre vertical.
      setConfig({ ...s.config, verticalMovement: true });
      setBoard(s.board);
      setScore(s.score);
      scoreRef.current = s.score;
      void storage.get<number>(REPORTED_KEY).then((v) => {
        reportedRef.current = v ?? 0;
      });
      setMovesLeft(s.movesLeft);
      movesLeftRef.current = s.movesLeft;
      setShowConfig(false);
    },
    [gameOver, showConfig, isProcessing, board, score, movesLeft, config],
  );

  const initializeBoard = useCallback(() => {
    // Nueva partida desde Opciones a mitad de juego: no perder la puntuación.
    clearTimers();
    const prev = scoreRef.current;
    if (submitOnce()) setBest((b) => Math.max(b, prev));
    reportedRef.current = 0;
    void storage.remove(REPORTED_KEY);
    setDestroyingGems([]);
    setBlasts([]);
    setNewGems([]);
    setConfirmEnd(false);
    setBoard(createBoard(config.figureType));
    void storage.set(SET_KEY, config.figureType);
    setScore(0);
    scoreRef.current = 0;
    setMovesLeft(TOTAL_MOVES);
    movesLeftRef.current = TOTAL_MOVES;
    setGameOver(false);
    setIsProcessing(false);
    setSelected(null);
    setShowConfig(false);
    setReshuffled(false);
    submittedRef.current = false;
  }, [config.figureType, clearTimers, submitOnce]);

  // Sin partida guardada: tablero nuevo de inmediato (antes había que pasar por
  // la pantalla de opciones y pulsar «Jugar»).
  useEffect(() => {
    if (hydrated && setReady && board.length === 0 && !showConfig) initializeBoard();
  }, [hydrated, setReady, board.length, showConfig, initializeBoard]);

  const canInteract =
    !gameOver && !isProcessing && !(config.limitedMoves && movesLeft <= 0);

  // Pista: tras unos segundos sin jugar, sugiere la mejor jugada disponible.
  useEffect(() => {
    setHint(null);
    if (!canInteract || showConfig || board.length === 0) return;
    const id = setTimeout(() => setHint(findHintMove(board)), HINT_DELAY_MS);
    return () => clearTimeout(id);
  }, [board, canInteract, showConfig, selected]);

  const finishGame = useCallback(() => {
    if (!mountedRef.current) return;
    clearTimers();
    setGameOver(true);
    setIsProcessing(false);
    setConfirmEnd(false);
    const final = scoreRef.current;
    if (!submittedRef.current && final > reportedRef.current) {
      submittedRef.current = true;
      onScoreRef.current(final, { difficulty: modeRef.current });
      if (final > best) setBest(final);
    }
    reportedRef.current = 0;
    void storage.remove(REPORTED_KEY);
  }, [best, clearTimers]);

  // Resuelve todas las reacciones en cadena de un movimiento. `origin` es la
  // celda que el jugador acaba de mover: si su jugada gana un premio, el premio
  // nace justo ahí (solo aplica al primer paso, no a las cascadas siguientes).
  const resolve = useCallback(
    (currentBoard: Board, origin?: Pos, depth = 1, forced?: ResolveStep) => {
      const step = forced ?? resolveStep(currentBoard, origin);

      if (!step) {
        if (config.limitedMoves && movesLeftRef.current <= 0) {
          finishGame();
          return;
        }
        if (!hasValidMove(currentBoard)) {
          setBoard(reshuffle(currentBoard, config.figureType));
          setReshuffled(true);
          later(() => setReshuffled(false), 1500);
        }
        setIsProcessing(false);
        return;
      }

      setDestroyingGems(step.cleared);
      setBlasts(step.detonations);
      // Cada paso de la cascada sube de tono; desde el segundo, «¡Combo ×n!».
      AudioService.play('pop', Math.min(1 + (depth - 1) * 0.15, 2));
      if (step.detonations.length > 0) AudioService.play('reward');
      if (depth >= 2) setCombo({ n: depth, key: Date.now() });
      later(() => {
        const cleared = removeMatches(currentBoard, step.cleared);
        const withPrizes = placePrizes(cleared, step.prizes);
        // Multiplicador de combo: el paso n de una cascada vale ×n.
        scoreRef.current +=
          (step.cleared.length +
            step.prizes.length * PRIZE_BONUS +
            step.detonations.length * BLAST_BONUS) *
          depth;
        setScore(scoreRef.current);
        setDestroyingGems([]);
        setBlasts([]);
        const { board: filled, newGems: spawned } = fillEmptySpaces(
          withPrizes,
          config.verticalMovement,
          config.figureType,
        );
        setBoard(filled);
        setNewGems(spawned);
        later(() => {
          setNewGems([]);
          resolve(filled, undefined, depth + 1);
        }, MATCH_ANIM_MS);
      }, MATCH_ANIM_MS);
    },
    [config.limitedMoves, config.verticalMovement, config.figureType, finishGame, later],
  );

  const trySwap = useCallback(
    (a: Pos, b: Pos) => {
      setHint(null);
      const swapped = swap(board, a, b);
      // Combinar comodines: vale aunque el intercambio no forme línea.
      const combined = comboSwap(board, a, b);
      const matches = combined ? [] : findMatches(swapped);

      if (!combined && matches.length === 0) {
        setIsProcessing(true);
        setBoard(swapped);
        later(() => {
          setBoard(board);
          setIsProcessing(false);
        }, INVALID_REVERT_MS);
        return;
      }

      setIsProcessing(true);
      if (config.limitedMoves) {
        movesLeftRef.current -= 1;
        setMovesLeft(movesLeftRef.current);
      }
      setBoard(swapped);
      // `b` es donde acaba la ficha que el jugador arrastró: ahí nace el premio.
      resolve(swapped, b, 1, combined ?? undefined);
    },
    [board, config.limitedMoves, resolve, later],
  );

  const handleSelect = (row: number, col: number) => {
    if (!canInteract) return;
    if (!selected) {
      setSelected({ row, col });
      return;
    }
    if (selected.row === row && selected.col === col) {
      setSelected(null);
      return;
    }
    if (areAdjacent(selected, { row, col })) {
      const from = selected;
      setSelected(null);
      trySwap(from, { row, col });
    } else {
      setSelected({ row, col });
    }
  };

  // Teclado: Enter/Espacio seleccionan (y con una ficha ya seleccionada,
  // intercambian con la vecina); las flechas mueven el foco por el tablero.
  const boardRef = useRef<HTMLDivElement>(null);
  const onGemKey = (row: number, col: number, e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleSelect(row, col);
      return;
    }
    const step: Record<string, Pos> = {
      ArrowUp: { row: -1, col: 0 },
      ArrowDown: { row: 1, col: 0 },
      ArrowLeft: { row: 0, col: -1 },
      ArrowRight: { row: 0, col: 1 },
    };
    const d = step[e.key];
    if (!d) return;
    e.preventDefault();
    const r = clamp(row + d.row, 0, BOARD_SIZE - 1);
    const c = clamp(col + d.col, 0, BOARD_SIZE - 1);
    setFocusPos({ row: r, col: c });
    boardRef.current?.querySelector<HTMLElement>(`[data-cell="${r}-${c}"]`)?.focus();
  };

  const gemLabel = (row: number, col: number): string => {
    const gem = board[row]?.[col];
    const base = t('fig.cell', { name: gem?.t ?? t('fig.empty'), r: row + 1, c: col + 1 });
    return gem?.p ? `${base}, ${t(`fig.power.${gem.p}`)}` : base;
  };

  // ---- Arrastre animado de fichas (sigue al dedo hacia un vecino) ----
  const cellRef = useRef(0);
  const dragRef = useRef<DragState | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);

  const inBounds = (r: number, c: number) =>
    r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE;

  const onGemDown = (row: number, col: number, e: React.PointerEvent<HTMLDivElement>) => {
    if (!canInteract) return;
    cellRef.current = e.currentTarget.getBoundingClientRect().width;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const d: DragState = { row, col, sx: e.clientX, sy: e.clientY, dx: 0, dy: 0, dir: null };
    dragRef.current = d;
    setDrag(d);
  };

  const onGemMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d) return;
    const cell = cellRef.current || 40;
    const rdx = e.clientX - d.sx;
    const rdy = e.clientY - d.sy;
    let dx = 0;
    let dy = 0;
    let dir: Pos | null = null;
    if (Math.abs(rdx) > Math.abs(rdy)) {
      const dc = Math.sign(rdx);
      if (Math.abs(rdx) > 4 && inBounds(d.row, d.col + dc)) {
        dir = { row: 0, col: dc };
        dx = clamp(rdx, -cell, cell);
      }
    } else {
      const dr = Math.sign(rdy);
      if (Math.abs(rdy) > 4 && inBounds(d.row + dr, d.col)) {
        dir = { row: dr, col: 0 };
        dy = clamp(rdy, -cell, cell);
      }
    }
    const nd = { ...d, dx, dy, dir };
    dragRef.current = nd;
    setDrag(nd);
  };

  const onGemUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    dragRef.current = null;
    setDrag(null);
    if (!d) return;
    const movedFar = Math.abs(e.clientX - d.sx) > 6 || Math.abs(e.clientY - d.sy) > 6;
    if (!movedFar) {
      handleSelect(d.row, d.col);
      return;
    }
    const cell = cellRef.current || 40;
    const threshold = cell * 0.4;
    if (d.dir && (Math.abs(d.dx) > threshold || Math.abs(d.dy) > threshold)) {
      const target = { row: d.row + d.dir.row, col: d.col + d.dir.col };
      if (inBounds(target.row, target.col)) {
        setSelected(null);
        trySwap({ row: d.row, col: d.col }, target);
      }
    }
  };

  // Cancelación del puntero (gesto del sistema): suelta el arrastre sin intercambiar.
  const onGemCancel = () => {
    dragRef.current = null;
    setDrag(null);
  };

  const gemOffset = (r: number, c: number): { x: number; y: number } | null => {
    if (!drag) return null;
    if (drag.row === r && drag.col === c) return { x: drag.dx, y: drag.dy };
    if (drag.dir && r === drag.row + drag.dir.row && c === drag.col + drag.dir.col) {
      return { x: -drag.dx, y: -drag.dy };
    }
    return null;
  };

  const outOfMoves = config.limitedMoves && movesLeft <= 0;

  // Premio que está estallando en esta celda (para la onda expansiva).
  const blastAt = (row: number, col: number): Power | null =>
    blasts.find((b) => b.at.row === row && b.at.col === col)?.power ?? null;

  return (
    <main className="mx-auto flex min-h-full w-full max-w-md flex-col items-center px-3 py-4">
      <div className="mb-3 w-full">
        <div className="mb-2 flex items-center justify-between">
          <button
            onClick={onExit}
            aria-label={t('common.exit')}
            className="rounded-lg bg-app-surface px-3 py-2 hover:bg-app-surface2"
          >
            ←
          </button>
          <HelpButton title={t('game.figures.title')} text={t('fig.help')} />
        </div>
        <img src={logo} alt="Figures" className="block w-full" />
      </div>

      {showConfig ? (
        <ConfigPanel
          t={t}
          config={config}
          setConfig={setConfig}
          startGame={initializeBoard}
          best={best}
        />
      ) : gameOver ? (
        <div className="flex flex-col items-center gap-3 text-center">
          <h3 className="text-2xl font-bold">{t('fig.gameOver')}</h3>
          <p className="text-lg">
            {t('fig.score', { n: '' })}
            <strong className="text-brand">{score}</strong>
          </p>
          <p className="text-sm text-app-muted">
            {t('fig.bestShort', { n: '' })}
            <strong>{best}</strong>
            {score >= best && score > 0 ? t('fig.newRecord') : ''}
          </p>
          <div className="flex gap-2">
            <Button onClick={initializeBoard}>{t('common.playAgain')}</Button>
            <Button variant="ghost" onClick={() => setShowConfig(true)}>
              {t('common.options')}
            </Button>
          </div>
        </div>
      ) : (
        <>
          <div className="relative w-full">
            {combo && (
              <div
                key={combo.key}
                className="fig-combo pointer-events-none absolute inset-x-0 top-1/3 z-30 text-center text-4xl font-extrabold text-amber-300"
                aria-live="polite"
                onAnimationEnd={() => setCombo(null)}
              >
                {t('fig.combo', { n: combo.n })}
              </div>
            )}
            <div
              ref={boardRef}
              role="group"
              aria-label={t('fig.board')}
              className="mb-3 grid grid-cols-8 gap-1 rounded-xl bg-app-surface p-2"
            >
              {board.map((row, rowIndex) =>
                row.map((gem, colIndex) => (
                  <Gem
                    key={`${rowIndex}-${colIndex}`}
                    gem={gem}
                    blast={blastAt(rowIndex, colIndex)}
                    figureType={config.figureType}
                    vertical={config.verticalMovement}
                    offset={gemOffset(rowIndex, colIndex)}
                    noTransition={
                      !!drag &&
                      ((drag.row === rowIndex && drag.col === colIndex) ||
                        (!!drag.dir &&
                          rowIndex === drag.row + drag.dir.row &&
                          colIndex === drag.col + drag.dir.col))
                    }
                    onPointerDown={(e) => onGemDown(rowIndex, colIndex, e)}
                    onPointerMove={onGemMove}
                    onPointerUp={onGemUp}
                    onPointerCancel={onGemCancel}
                    label={gemLabel(rowIndex, colIndex)}
                    cellId={`${rowIndex}-${colIndex}`}
                    tabIndex={
                      focusPos.row === rowIndex && focusPos.col === colIndex ? 0 : -1
                    }
                    onKeyDown={(e) => onGemKey(rowIndex, colIndex, e)}
                    isDestroying={destroyingGems.some(
                      (g) => g.row === rowIndex && g.col === colIndex,
                    )}
                    isSelected={
                      !!selected && selected.row === rowIndex && selected.col === colIndex
                    }
                    isHint={
                      !!hint &&
                      hint.some((h) => h.row === rowIndex && h.col === colIndex)
                    }
                    isNew={newGems.some((g) => g.row === rowIndex && g.col === colIndex)}
                    newPosition={newGems.findIndex(
                      (g) => g.row === rowIndex && g.col === colIndex,
                    )}
                  />
                )),
              )}
            </div>
          </div>
          <div className="flex items-center gap-4 font-mono text-sm">
            <span>
              {t('fig.points')}: <strong className="text-brand">{score}</strong>
            </span>
            <span className="text-app-muted">{t('fig.bestShort', { n: best })}</span>
            {config.limitedMoves && <span>{t('fig.movesShort')}: {movesLeft}</span>}
          </div>
          {reshuffled && (
            <div className="mt-2 font-semibold text-brand">{t('fig.reshuffled')}</div>
          )}
          {outOfMoves && <div className="mt-2 text-app-muted">{t('fig.noMoves')}</div>}
          {confirmEnd ? (
            <div className="mt-3 flex flex-col items-center gap-2 rounded-xl bg-app-surface px-4 py-3 text-center">
              <p className="text-sm font-semibold">{t('fig.endConfirm')}</p>
              <div className="flex gap-2">
                <Button onClick={finishGame} disabled={isProcessing}>
                  {t('fig.end')}
                </Button>
                <Button variant="ghost" onClick={() => setConfirmEnd(false)}>
                  {t('common.cancel')}
                </Button>
              </div>
            </div>
          ) : (
            <div className="mt-3 flex gap-2">
              {/* Modo ilimitado: la partida no acaba sola, así que se ofrece
                  terminarla para que la puntuación cuente. */}
              {!config.limitedMoves && (
                <button
                  className="rounded-lg bg-app-surface px-4 py-2 text-sm hover:bg-app-surface2 disabled:opacity-50"
                  onClick={() => setConfirmEnd(true)}
                  disabled={isProcessing}
                >
                  {t('fig.end')}
                </button>
              )}
              <button
                className="rounded-lg bg-app-surface px-4 py-2 text-sm hover:bg-app-surface2"
                onClick={() => setShowConfig(true)}
              >
                {t('common.options')}
              </button>
            </div>
          )}
        </>
      )}
    </main>
  );
}

function ConfigPanel({
  t,
  config,
  setConfig,
  startGame,
  best,
}: {
  t: TFn;
  config: Config;
  setConfig: (c: Config) => void;
  startGame: () => void;
  best: number;
}) {
  const selectClass =
    'rounded-lg border border-app-border bg-app-surface p-2 text-app-text';
  return (
    <div className="flex w-full flex-col items-center gap-4">
      <Button onClick={startGame} className="px-8">
        {t('fig.play')}
      </Button>
      {best > 0 && <p className="text-sm text-app-muted">{t('fig.bestShort', { n: best })}</p>}

      <div className="flex w-full flex-col gap-3">
        <Row label={t('fig.figures')}>
          <select
            value={config.figureType}
            onChange={(e) =>
              setConfig({ ...config, figureType: e.target.value as FigureType })
            }
            className={selectClass}
          >
            {FIGURE_SET_OPTIONS.map(({ value }) => (
              <option key={value} value={value}>
                {t(`figset.${value}`)}
              </option>
            ))}
          </select>
        </Row>
        <Row label={t('fig.mode')}>
          <select
            value={config.limitedMoves ? 'limited' : 'unlimited'}
            onChange={(e) =>
              setConfig({ ...config, limitedMoves: e.target.value === 'limited' })
            }
            className={selectClass}
          >
            <option value="limited">{t('fig.movesN', { n: TOTAL_MOVES })}</option>
            <option value="unlimited">{t('fig.unlimited')}</option>
          </select>
        </Row>
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-app-border bg-app-surface/50 px-4 py-3">
      <span className="font-medium">{label}</span>
      {children}
    </div>
  );
}
