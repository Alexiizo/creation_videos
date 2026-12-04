// "Réglages": is the tool ready (the same checks as `npm run doctor`), how to set the keys, the shortcuts.

import { CircleAlert, CircleCheck, RefreshCw, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import type { HealthCheck } from '../../shared/api';
import { Badge, Button, SectionTitle, Spinner } from '../components/ui';
import { errorText } from '../lib/api';
import { useHealth } from '../lib/health';
import { useToasts } from '../lib/toasts';

const STATUS: Record<HealthCheck['status'], { icon: typeof CircleCheck; tone: string; label: string }> = {
  ok: { icon: CircleCheck, tone: 'text-ok', label: 'prêt' },
  warn: { icon: TriangleAlert, tone: 'text-warn', label: 'à régler' },
  error: { icon: CircleAlert, tone: 'text-danger', label: 'bloquant' },
};

const SHORTCUTS: readonly [string, string][] = [
  ['Ctrl+K', 'ouvrir ou fermer le panneau Claude'],
  ['Ctrl+Entrée', 'envoyer la demande à Claude'],
  ['Ctrl+S', 'enregistrer (vidéo, mascotte)'],
  ['Espace', 'lecture / pause de l’aperçu'],
];

function Check({ check }: { check: HealthCheck }) {
  const status = STATUS[check.status];
  const Icon = status.icon;
  return (
    <li className="flex gap-3 py-3">
      <Icon size={20} className={`mt-0.5 shrink-0 ${status.tone}`} aria-label={status.label} />
      <div className="min-w-0">
        <p className="font-semibold">{check.label}</p>
        <p className="text-sm break-words text-muted">{check.detail}</p>
        {check.status !== 'ok' && check.fix && <p className="mt-1 text-sm text-ink-soft">→ {check.fix}</p>}
      </div>
    </li>
  );
}

export function Settings() {
  const { health, refresh } = useHealth();
  const { notify } = useToasts();
  const [checking, setChecking] = useState(false);
  const recheck = async () => {
    setChecking(true);
    try {
      await refresh();
    } catch (error) {
      notify({ kind: 'error', text: errorText(error) });
    } finally {
      setChecking(false);
    }
  };
  const problems = health?.checks.filter((check) => check.status !== 'ok').length ?? 0;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 p-4 md:p-6">
      <section className="card p-5">
        <SectionTitle
          action={
            <Button size="sm" icon={RefreshCw} busy={checking} onClick={() => void recheck()}>
              Revérifier
            </Button>
          }
        >
          Santé de l’Atelier{' '}
          {health && (
            <Badge tone={problems === 0 ? 'ok' : 'warn'}>
              {problems === 0 ? 'tout est prêt' : `${problems} à régler`}
            </Badge>
          )}
        </SectionTitle>
        {!health ? (
          <Spinner />
        ) : (
          <ul className="divide-y divide-line">
            {health.checks.map((check) => (
              <Check key={check.id} check={check} />
            ))}
          </ul>
        )}
        {health && (
          <p className="mt-3 text-xs text-muted">
            Version {health.version} · même diagnostic en ligne de commande : npm run doctor
          </p>
        )}
      </section>

      <section className="card flex flex-col gap-3 p-5 text-sm text-ink-soft">
        <SectionTitle>Les clés</SectionTitle>
        <p>
          Les clés vivent dans le fichier <code>.env</code> à la racine du projet (copie de <code>.env.example</code>).
          Il ne va jamais dans git, Claude ne le lit jamais, et l’Atelier vérifie seulement qu’une clé est présente,
          sans jamais l’afficher.
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <code>ELEVENLABS_API_KEY</code> : la voix des mascottes (elevenlabs.io → Settings → API keys).
          </li>
          <li>
            <code>ATELIER_CLAUDE</code> (facultatif) : le chemin de <code>claude</code> s’il n’est pas trouvé tout seul.
          </li>
          <li>
            <code>ATELIER_PORT</code>, <code>ATELIER_OPEN=0</code> (facultatifs) : le port, et ne pas ouvrir le
            navigateur au démarrage.
          </li>
        </ul>
        <p>
          Après une modification de <code>.env</code>, arrête l’Atelier (Ctrl+C dans son terminal) et relance{' '}
          <code>npm start</code>.
        </p>
      </section>

      <section className="card p-5">
        <SectionTitle>Raccourcis</SectionTitle>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          {SHORTCUTS.map(([keys, what]) => (
            <div key={keys} className="contents">
              <dt>
                <kbd className="rounded-md border border-line-strong bg-paper px-1.5 py-0.5 font-mono text-xs">
                  {keys}
                </kbd>
              </dt>
              <dd className="text-ink-soft">{what}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
