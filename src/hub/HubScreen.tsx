import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { games } from '../core/registry';
import { ScoreService, type ScoreEntry } from '../core/ScoreService';
import { useRewards, canClaimToday, dateKey } from '../core/RewardService';
import { useSettings } from '../core/settings';
import { useT } from '../core/i18n';
import dashboardBg from '../assets/backgrounds/dashboard.webp';
import HeroCard from './HeroCard';
import GameTile from './GameTile';
import MindInvite from './MindInvite';
import { IS_IOS } from '../core/platform';

// Destellos aleatorios (posición/tamaño/ritmo fijos por sesión).
function makeTwinkles(n: number) {
  return Array.from({ length: n }, () => ({
    top: Math.random() * 92 + '%',
    left: Math.random() * 94 + '%',
    size: 2 + Math.random() * 4,
    dur: 2.2 + Math.random() * 3.5,
    delay: Math.random() * 4,
  }));
}

/** Índice del juego destacado del día (rota cada día). Se cuenta en UTC a
 *  partir de la fecha LOCAL para que el horario de verano no desfase el día. */
function dailyIndex(count: number): number {
  const now = new Date();
  const day = Math.round(
    (Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(now.getFullYear(), 0, 0)) /
      86_400_000,
  );
  return day % count;
}

const PLAYABLE = games.filter((g) => g.available);

export default function HubScreen() {
  const t = useT();
  const [best, setBest] = useState<Record<string, ScoreEntry | null>>({});
  const lastClaim = useRewards((s) => s.lastClaim);
  const motion = useSettings((s) => s.motion);
  const hidden = useSettings((s) => s.hidden);
  const bgRef = useRef<HTMLDivElement>(null);
  const twinkles = useMemo(() => (motion ? makeTwinkles(16) : []), [motion]);

  // Parallax: puntero (escritorio) + giroscopio (Android). Se escribe el
  // transform directo en el DOM (1 vez por frame) en vez de usar estado: el
  // giroscopio dispara ~60 eventos/s y re-renderizaría todo el hub.
  useEffect(() => {
    const el = bgRef.current;
    if (!motion || !el) return;
    let raf = 0;
    let px = 0;
    let py = 0;
    const apply = () => {
      raf = 0;
      el.style.transform = `scale(1.08) translate(${px}px, ${py}px)`;
    };
    const queue = (x: number, y: number) => {
      px = x;
      py = y;
      if (!raf) raf = requestAnimationFrame(apply);
    };
    const onPointer = (e: PointerEvent) => {
      const x = (e.clientX / window.innerWidth - 0.5) * 2;
      const y = (e.clientY / window.innerHeight - 0.5) * 2;
      queue(-x * 12, -y * 12);
    };
    const onTilt = (e: DeviceOrientationEvent) => {
      const gx = Math.max(-1, Math.min(1, (e.gamma ?? 0) / 30));
      const gy = Math.max(-1, Math.min(1, ((e.beta ?? 0) - 45) / 30));
      queue(-gx * 14, -gy * 14);
    };
    window.addEventListener('pointermove', onPointer);
    window.addEventListener('deviceorientation', onTilt);
    return () => {
      window.removeEventListener('pointermove', onPointer);
      window.removeEventListener('deviceorientation', onTilt);
      cancelAnimationFrame(raf);
      el.style.transform = 'scale(1.08)';
    };
  }, [motion]);
  const dailyAvailable = canClaimToday({ lastClaim }, dateKey(new Date()));

  useEffect(() => {
    let active = true;
    Promise.all(games.map((g) => ScoreService.getDisplayBest(g))).then((results) => {
      if (!active) return;
      setBest(Object.fromEntries(games.map((g, i) => [g.id, results[i]])));
    });
    return () => {
      active = false;
    };
  }, []);

  // Juegos que el usuario dejó visibles en Ajustes (si ocultara todos, se
  // muestran todos). Memorizados: si se recalculan en cada render, el efecto de
  // fx aleatorios se reinicia continuamente y nunca llega a dispararse.
  const playable = useMemo(() => {
    const shown = PLAYABLE.filter((g) => !hidden.includes(g.id));
    return shown.length > 0 ? shown : PLAYABLE;
  }, [hidden]);
  const featured = playable[dailyIndex(playable.length)];
  const rest = playable.filter((g) => g.id !== featured?.id);

  // Efecto aleatorio sobre la figura de un juego al azar (brinco, crecer,
  // brillo, destello o "todos"). Una a la vez, con pausas variables.
  const [fx, setFx] = useState<{ id: string; cls: string } | null>(null);
  const playableIds = useMemo(() => playable.map((g) => g.id), [playable]);
  useEffect(() => {
    if (!motion || playableIds.length === 0) return;
    const effects = ['art-fx-jump', 'art-fx-grow', 'art-fx-glow', 'art-fx-sparkle', 'art-fx-all'];
    let alive = true;
    let next: ReturnType<typeof setTimeout>;
    let clear: ReturnType<typeof setTimeout>;
    const tick = () => {
      if (!alive) return;
      const id = playableIds[Math.floor(Math.random() * playableIds.length)];
      const cls = effects[Math.floor(Math.random() * effects.length)];
      setFx({ id, cls });
      // Limpia tras la animación para poder volver a dispararla luego.
      clear = setTimeout(() => alive && setFx(null), 1300);
      next = setTimeout(tick, 1600 + Math.random() * 2600);
    };
    next = setTimeout(tick, 1400);
    return () => {
      alive = false;
      clearTimeout(next);
      clearTimeout(clear);
    };
  }, [motion, playableIds]);

  return (
    <div className="relative min-h-full">
      {/* Fondo del dashboard (con parallax) */}
      <div
        ref={bgRef}
        className="fixed inset-0 -z-10 bg-cover bg-center transition-transform duration-300 ease-out"
        style={{ backgroundImage: `url(${dashboardBg})`, transform: 'scale(1.08)' }}
      />
      <div className="fixed inset-0 -z-10 bg-app-bg/55" />
      {/* Destellos aleatorios */}
      {twinkles.length > 0 && (
        <div className="pointer-events-none fixed inset-0 -z-10">
          {twinkles.map((tw, i) => (
            <span
              key={i}
              className="twinkle absolute rounded-full bg-white shadow-[0_0_6px_2px_rgba(255,255,255,0.5)]"
              style={
                {
                  top: tw.top,
                  left: tw.left,
                  width: tw.size,
                  height: tw.size,
                  '--tw-dur': `${tw.dur}s`,
                  '--tw-delay': `${tw.delay}s`,
                } as CSSProperties
              }
            />
          ))}
        </div>
      )}

      <main className="mx-auto flex min-h-full max-w-2xl flex-col px-4 py-6">
        <header className="mb-6 flex items-start justify-between gap-2">
          <div>
            <img
              src={`${import.meta.env.BASE_URL}art/sesolibre.webp`}
              alt="SesoLibre"
              className="h-12 w-auto drop-shadow"
            />
            <p
              className="mt-1.5 whitespace-nowrap bg-clip-text text-xl font-extrabold leading-none tracking-tight text-transparent"
              style={{ backgroundImage: 'linear-gradient(90deg, #f49101, #e5017e)' }}
            >
              {t('app.subtitle')}
            </p>
            <p className="mt-1 text-xs text-slate-300/80">{t('hub.tagline')}</p>
          </div>
          <nav className="flex shrink-0 gap-1">
            <Link
              to="/rewards"
              aria-label={t('nav.rewards')}
              className="relative rounded-lg border border-app-border/60 bg-app-surface/70 px-2.5 py-2 backdrop-blur hover:bg-app-surface"
            >
              🎁
              {dailyAvailable && (
                <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-rose-500 ring-2 ring-app-bg" />
              )}
            </Link>
            <Link
              to="/records"
              aria-label={t('nav.records')}
              className="rounded-lg border border-app-border/60 bg-app-surface/70 px-2.5 py-2 backdrop-blur hover:bg-app-surface"
            >
              🏆
            </Link>
            <Link
              to="/settings"
              aria-label={t('nav.settings')}
              className="rounded-lg border border-app-border/60 bg-app-surface/70 px-2.5 py-2 backdrop-blur hover:bg-app-surface"
            >
              ⚙️
            </Link>
          </nav>
        </header>

        {featured && (
          <div className="mb-4">
            <HeroCard
              game={featured}
              best={best[featured.id] ?? null}
              fxClass={fx?.id === featured.id ? fx.cls : ''}
            />
          </div>
        )}

        <section className="grid grid-cols-2 gap-4">
          {rest.map((game, i) => (
            <GameTile
              key={game.id}
              game={game}
              best={best[game.id] ?? null}
              index={i}
              animate={motion}
              fxClass={fx?.id === game.id ? fx.cls : ''}
            />
          ))}
        </section>

        {/* Invita a una prueba de Google Play: no aplica (ni se permite) en iOS. */}
        {!IS_IOS && <MindInvite />}

        <footer className="mt-auto pt-8 text-center text-xs">
          <p className="font-semibold text-sky-300/90">{t('hub.slogan')}</p>
          <p className="mt-1 text-slate-400">
            <a
              href="https://sesolibre.com"
              target="_blank"
              rel="noopener noreferrer"
              className="text-brand hover:underline"
            >
              SesoLibre.com
            </a>
            <span className="mx-2">·</span>v{__APP_VERSION__}<span className="mx-2">·</span>
            {t('hub.footer')}
          </p>
        </footer>
      </main>
    </div>
  );
}
