import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import './g2048.css';
import {
  canMove,
  maxTile,
  move,
  newGame,
  WIN_VALUE,
  type Dir,
  type GameState,
  type Tile,
} from './logic';
import type { GameProps } from '../../core/registry';
import { AudioService } from '../../core/AudioService';
import { ScoreService } from '../../core/ScoreService';
import { useGameSave } from '../../core/saves';
import { bigCelebrate } from '../../anim/particles';
import { useT } from '../../core/i18n';
import Button from '../../ui/Button';
import HelpButton from '../../ui/HelpButton';

const SIZE = 4;
// Tamaño del tablero: crece con la letra base en tablets (index.css).
const BOARD = 'min(92vw, 26rem)';
const GAP = 'calc(' + BOARD + ' * 0.03)';
const CELL = `calc((${BOARD} - ${GAP} * ${SIZE + 1}) / ${SIZE})`;
const SLIDE_MS = 110;
// Distancia mínima del gesto para contar como deslizamiento.
const SWIPE_PX = 24;

/** Colores por valor: tonos de la marca (ámbar → coral → magenta → violeta). */
const COLORS: Record<number, [string, string]> = {
  2: ['#2a2342', '#e9e3ff'],
  4: ['#352a55', '#e9e3ff'],
  8: ['#f59e0b', '#1f1300'],
  16: ['#f97316', '#1f0d00'],
  32: ['#ef4444', '#fff'],
  64: ['#e11d48', '#fff'],
  128: ['#db2777', '#fff'],
  256: ['#c026d3', '#fff'],
  512: ['#9333ea', '#fff'],
  1024: ['#6d28d9', '#fff'],
  2048: ['#fbbf24', '#2a1700'],
};
const tileColors = (v: number): [string, string] => COLORS[v] ?? ['#0ea5e9', '#fff'];

// Partida guardada (continuar al volver).
interface G2048Save {
  v: 1;
  state: GameState;
}

export default function G2048Game({ onScore, onExit }: GameProps) {
  const t = useT();
  const [game, setGame] = useState<GameState>(() => newGame(SIZE));
  const [ghosts, setGhosts] = useState<Tile[]>([]);
  const [best, setBest] = useState(0);
  const [over, setOver] = useState(false);
  const [showWin, setShowWin] = useState(false);
  const [confirmNew, setConfirmNew] = useState(false);
  const [gain, setGain] = useState<{ n: number; key: number } | null>(null);
  const gameRef = useRef(game);
  gameRef.current = game;
  const submittedRef = useRef(false);
  const onScoreRef = useRef(onScore);
  onScoreRef.current = onScore;
  const ghostTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    void ScoreService.getBest('g2048').then((b) => b && setBest(b.value));
  }, []);

  /** Envía la puntuación una sola vez por partida (fin, nueva partida o salir). */
  const submit = useCallback(() => {
    const s = gameRef.current.score;
    if (submittedRef.current || s <= 0) return;
    submittedRef.current = true;
    onScoreRef.current(s);
  }, []);

  // Salir a media partida también cuenta la puntuación.
  useEffect(
    () => () => {
      if (ghostTimer.current) clearTimeout(ghostTimer.current);
      submit();
    },
    [submit],
  );

  useGameSave<G2048Save>(
    'g2048',
    1,
    () => (over ? null : { v: 1, state: game }),
    (s) => {
      setGame(s.state);
      setOver(!canMove(s.state));
    },
    [game, over],
  );

  const doMove = useCallback(
    (dir: Dir) => {
      if (over || showWin || confirmNew) return;
      const res = move(gameRef.current, dir);
      if (!res.moved) return;
      AudioService.play(res.merges.length ? 'pop' : 'click');
      setGame(res.state);
      setBest((b) => Math.max(b, res.state.score));
      if (res.gained) setGain({ n: res.gained, key: res.state.nextId });
      // Las fichas combinadas se ven llegar a su destino antes de fundirse.
      setGhosts(res.ghosts);
      if (ghostTimer.current) clearTimeout(ghostTimer.current);
      ghostTimer.current = setTimeout(() => setGhosts([]), SLIDE_MS);
      if (res.state.won && !gameRef.current.won && !res.state.keepPlaying) {
        AudioService.play('win');
        bigCelebrate();
        setShowWin(true);
      }
      if (!canMove(res.state)) {
        setOver(true);
        AudioService.play('lose');
        gameRef.current = res.state;
        submit();
      }
    },
    [over, showWin, confirmNew, submit],
  );

  // Teclado: flechas y WASD.
  useEffect(() => {
    const keys: Record<string, Dir> = {
      ArrowUp: 'up',
      ArrowDown: 'down',
      ArrowLeft: 'left',
      ArrowRight: 'right',
      w: 'up',
      s: 'down',
      a: 'left',
      d: 'right',
    };
    const onKey = (e: KeyboardEvent) => {
      const dir = keys[e.key];
      if (!dir) return;
      e.preventDefault();
      doMove(dir);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [doMove]);

  // Gestos: deslizar el dedo (o arrastrar con el ratón) sobre el tablero o en
  // la zona libre de abajo, no solo sobre el tablero. Un toque no llega a
  // SWIPE_PX, así que los botones siguen funcionando.
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const onPointerDown = (e: React.PointerEvent) => {
    startRef.current = { x: e.clientX, y: e.clientY };
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const s = startRef.current;
    startRef.current = null;
    if (!s) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_PX) return;
    doMove(
      Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up',
    );
  };

  const restart = () => {
    submit();
    submittedRef.current = false;
    setGame(newGame(SIZE));
    setGhosts([]);
    setOver(false);
    setShowWin(false);
    setConfirmNew(false);
  };

  const keepPlaying = () => {
    setGame((g) => ({ ...g, keepPlaying: true }));
    setShowWin(false);
  };

  const tileStyle = (tile: Tile): CSSProperties => {
    const [bg, fg] = tileColors(tile.value);
    const digits = String(tile.value).length;
    return {
      width: CELL,
      height: CELL,
      transform: `translate(calc(${GAP} + (${CELL} + ${GAP}) * ${tile.c}), calc(${GAP} + (${CELL} + ${GAP}) * ${tile.r}))`,
      transition: `transform ${SLIDE_MS}ms ease-in-out`,
      background: bg,
      color: fg,
      fontSize: `calc(${CELL} * ${digits <= 2 ? 0.45 : digits === 3 ? 0.36 : 0.28})`,
      boxShadow: tile.value >= 128 ? `0 0 calc(${CELL} * 0.25) ${bg}99` : undefined,
    };
  };

  const top = maxTile(game);

  return (
    <main className="mx-auto flex min-h-app max-w-md flex-col items-center px-3 py-3">
      <div className="mb-3 flex w-full items-center justify-between">
        <button
          onClick={onExit}
          aria-label={t('common.exit')}
          className="rounded-lg bg-app-surface/80 px-3 py-2 backdrop-blur hover:bg-app-surface2"
        >
          ←
        </button>
        <div className="flex gap-2">
          <div className="relative min-w-[4.5rem] rounded-lg bg-app-surface/80 px-3 py-1 text-center backdrop-blur">
            <p className="text-[0.65rem] uppercase tracking-wide text-app-muted">
              {t('g2048.score')}
            </p>
            <p className="font-mono text-lg font-bold leading-tight" aria-live="polite">
              {game.score}
            </p>
            {gain && (
              <span
                key={gain.key}
                className="g2048-gain pointer-events-none absolute -top-1 right-2 font-mono text-sm font-bold text-amber-300"
              >
                +{gain.n}
              </span>
            )}
          </div>
          <div className="min-w-[4.5rem] rounded-lg bg-app-surface/80 px-3 py-1 text-center backdrop-blur">
            <p className="text-[0.65rem] uppercase tracking-wide text-app-muted">
              {t('g2048.best')}
            </p>
            <p className="font-mono text-lg font-bold leading-tight">
              {Math.max(best, game.score)}
            </p>
          </div>
        </div>
        <HelpButton title={t('game.g2048.title')} text={t('g2048.help')} />
      </div>

      {/* Zona de gestos: del tablero hasta el borde inferior (sin la cabecera,
          donde vive la ayuda, cuyo texto debe poder desplazarse). */}
      <div
        className="flex w-full flex-1 touch-none select-none flex-col items-center"
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => (startRef.current = null)}
      >
        <div
          className="relative rounded-xl"
          style={{ width: BOARD, height: BOARD, background: '#1a1330' }}
          role="application"
          aria-label={t('g2048.board', { max: top })}
        >
          {/* Casillas vacías */}
          {Array.from({ length: SIZE * SIZE }, (_, i) => (
            <div
              key={i}
              className="absolute left-0 top-0 rounded-lg bg-white/[0.06]"
              style={{
                width: CELL,
                height: CELL,
                transform: `translate(calc(${GAP} + (${CELL} + ${GAP}) * ${i % SIZE}), calc(${GAP} + (${CELL} + ${GAP}) * ${Math.floor(i / SIZE)}))`,
              }}
            />
          ))}
          {/* Fichas que se combinan, llegando a su destino */}
          {ghosts.map((g) => (
            <div
              key={`g${g.id}`}
              className="absolute left-0 top-0 flex items-center justify-center rounded-lg font-extrabold"
              style={tileStyle(g)}
            >
              {g.value}
            </div>
          ))}
          {game.tiles.map((tile) => (
            <div
              key={tile.id}
              className="absolute left-0 top-0"
              style={{
                transform: tileStyle(tile).transform,
                transition: tileStyle(tile).transition,
                zIndex: tile.merged ? 2 : 1,
              }}
            >
              <div
                className={`flex items-center justify-center rounded-lg font-extrabold ${
                  tile.isNew ? 'g2048-new' : tile.merged ? 'g2048-merge' : ''
                }`}
                style={{
                  ...tileStyle(tile),
                  transform: undefined,
                  transition: undefined,
                }}
              >
                {tile.value}
              </div>
            </div>
          ))}

          {(over || showWin) && (
            <div className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-3 rounded-xl bg-slate-950/80 text-center text-white">
              <p className="text-3xl font-extrabold">
                {over ? t('g2048.over') : t('g2048.won')}
              </p>
              <p className="text-sm text-white/80">
                {t('g2048.final', { score: game.score, max: top })}
              </p>
              <div className="flex gap-2">
                {showWin && !over && (
                  <Button onClick={keepPlaying}>{t('g2048.keepGoing')}</Button>
                )}
                <Button
                  variant={showWin && !over ? 'ghost' : 'primary'}
                  onClick={restart}
                >
                  {t('g2048.newGame')}
                </Button>
                {over && (
                  <Button variant="ghost" onClick={onExit}>
                    {t('common.exit')}
                  </Button>
                )}
              </div>
            </div>
          )}

          {confirmNew && (
            <div className="absolute inset-0 z-[45] flex flex-col items-center justify-center gap-3 rounded-xl bg-slate-950/80 text-center text-white">
              <p className="text-xl font-bold">{t('common.newGameConfirmTitle')}</p>
              <p className="text-sm text-white/70">{t('common.newGameConfirm')}</p>
              <div className="flex gap-2">
                <Button onClick={restart}>{t('g2048.newGame')}</Button>
                <Button variant="ghost" onClick={() => setConfirmNew(false)}>
                  {t('common.cancel')}
                </Button>
              </div>
            </div>
          )}
        </div>

        <p className="mt-3 text-center text-xs text-app-muted">
          {t('g2048.goal', { n: WIN_VALUE })}
        </p>
        <div className="mt-auto pt-4">
          <Button
            variant="ghost"
            onClick={() => (game.score > 0 && !over ? setConfirmNew(true) : restart())}
          >
            ↻ {t('g2048.newGame')}
          </Button>
        </div>
      </div>
    </main>
  );
}
