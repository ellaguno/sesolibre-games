import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import Screen from '../ui/Screen';
import { useSettings, type LangSetting } from '../core/settings';
import { games } from '../core/registry';
import { AudioService } from '../core/AudioService';
import { useT } from '../core/i18n';
import { blockedInitials } from '../core/online';
import InitialsInput from '../ui/InitialsInput';

function ToggleRow({
  label,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  checked: boolean;
  onChange: () => void;
  disabled?: boolean;
}) {
  return (
    <label
      className={`flex items-center justify-between rounded-xl border border-app-border bg-app-surface px-4 py-3 ${
        disabled ? 'opacity-60' : 'cursor-pointer'
      }`}
    >
      <span className="font-medium">{label}</span>
      <button
        role="switch"
        aria-checked={checked}
        onClick={onChange}
        disabled={disabled}
        className={`relative h-6 w-11 rounded-full transition ${checked ? 'bg-brand' : 'bg-app-surface2'}`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition ${checked ? 'left-[22px]' : 'left-0.5'}`}
        />
      </button>
    </label>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-app-border bg-app-surface px-4 py-3">
      <span className="font-medium">{label}</span>
      {children}
    </div>
  );
}

export default function SettingsScreen() {
  const t = useT();
  const {
    theme,
    sound,
    motion,
    lang,
    online,
    initials,
    toggleTheme,
    setSound,
    setMotion,
    setLang,
    setOnline,
    setInitials,
    hidden,
    setGameHidden,
  } = useSettings();
  const playable = games.filter((g) => g.available);
  const visibleCount = playable.filter((g) => !hidden.includes(g.id)).length;

  return (
    <Screen title={t('settings.title')}>
      <div className="flex flex-col gap-3">
        <ToggleRow
          label={t('settings.darkTheme')}
          checked={theme === 'dark'}
          onChange={toggleTheme}
        />
        <ToggleRow
          label={t('settings.sound')}
          checked={sound}
          onChange={() => {
            const next = !sound;
            setSound(next);
            if (next) AudioService.play('pop');
          }}
        />
        <ToggleRow
          label={t('settings.animations')}
          checked={motion}
          onChange={() => setMotion(!motion)}
        />
        <Row label={t('settings.language')}>
          <select
            value={lang}
            aria-label={t('settings.language')}
            onChange={(e) => setLang(e.target.value as LangSetting)}
            className="rounded-lg border border-app-border bg-app-surface2 p-2 text-app-text"
          >
            <option value="auto">{t('lang.auto')}</option>
            <option value="es">{t('lang.es')}</option>
            <option value="en">{t('lang.en')}</option>
          </select>
        </Row>
        <ToggleRow label={t('settings.online')} checked={online} onChange={() => setOnline(!online)} />
        <p className="-mt-1 px-1 text-xs text-app-muted">{t('settings.onlineHint')}</p>
        {online && (
          <Row label={t('settings.initials')}>
            <InitialsInput value={initials} onChange={setInitials} label={t('settings.initials')} />
          </Row>
        )}
        {online && blockedInitials(initials) && (
          <p className="-mt-1 px-1 text-xs text-red-400">{t('online.badInitials')}</p>
        )}
        <h2 className="mt-3 px-1 text-sm font-semibold text-app-muted">{t('settings.games')}</h2>
        <p className="-mt-2 px-1 text-xs text-app-muted">{t('settings.gamesHint')}</p>
        {playable.map((g) => {
          const shown = !hidden.includes(g.id);
          return (
            <ToggleRow
              key={g.id}
              label={`${g.emoji} ${t(`game.${g.id}.title`)}`}
              checked={shown}
              // Siempre queda al menos un juego en el inicio.
              disabled={shown && visibleCount <= 1}
              onChange={() => setGameHidden(g.id, shown)}
            />
          );
        })}
        <Link
          to="/credits"
          className="flex items-center justify-between rounded-xl border border-app-border bg-app-surface px-4 py-3 font-medium hover:bg-app-surface2"
        >
          {t('credits.title')} <span className="text-app-muted">›</span>
        </Link>
      </div>
    </Screen>
  );
}
