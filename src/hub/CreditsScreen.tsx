import Screen from '../ui/Screen';
import { resolveLang, useT } from '../core/i18n';
import { useSettings } from '../core/settings';
import { CREDITS } from './credits';

/** Créditos y licencias del material de terceros (Ajustes → Créditos). */
export default function CreditsScreen() {
  const t = useT();
  const lang = resolveLang(useSettings((s) => s.lang));
  return (
    <Screen title={t('credits.title')}>
      <p className="mb-4 text-sm text-app-muted">{t('credits.intro')}</p>
      <ul className="flex flex-col gap-3">
        {CREDITS.map((c) => (
          <li key={c.url} className="rounded-xl border border-app-border bg-app-surface px-4 py-3 text-sm">
            <p className="font-semibold">{c.what[lang]}</p>
            <p className="mt-1">
              {t('credits.by')}{' '}
              <a href={c.url} target="_blank" rel="noopener" className="text-sky-400 underline-offset-2 hover:underline">
                {c.author}
              </a>
            </p>
            <p className="text-app-muted">
              {c.licenseUrl ? (
                <a href={c.licenseUrl} target="_blank" rel="noopener" className="underline-offset-2 hover:underline">
                  {c.license}
                </a>
              ) : (
                c.license
              )}
            </p>
            {c.changes && <p className="mt-1 text-xs text-app-muted">{c.changes[lang]}</p>}
          </li>
        ))}
      </ul>
      <p className="mt-5 text-sm text-app-muted">{t('credits.own')}</p>
      <p className="mt-2 text-sm text-app-muted">{t('credits.software')}</p>
    </Screen>
  );
}
