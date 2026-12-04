// "Savoir": what Claude follows — the vision, the roadmap, the lessons, the playbooks. Read here, written by Claude.

import { BookOpen, FileText, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { KnowledgeDoc, KnowledgeEntry } from '../../shared/api';
import { Markdown } from '../components/Markdown';
import { Button, EmptyState, Spinner } from '../components/ui';
import { api, errorText } from '../lib/api';
import { useClaudePanel } from '../lib/claude-panel';
import { useAtelierEvent } from '../lib/events';
import { ago } from '../lib/format';
import { href } from '../lib/router';

const GROUPS: readonly KnowledgeEntry['group'][] = ['Projet', 'Playbooks'];
const PLAYBOOKS = 'radar, construction, viral, mascottes, prospection, offre, lancement, pilotage, conformité';
const WRITE_PLAYBOOKS_PROMPT = `Écris les playbooks de knowledge/ qui manquent (${PLAYBOOKS}) : chacun est le protocole que tu suivras dans l'Atelier, au niveau d'un expert de 2026, avec ses sources. Commence par celui qui débloque le plus la vision (docs/VISION.md), puis dis-moi lequel suit.`;

function useKnowledge() {
  const [entries, setEntries] = useState<KnowledgeEntry[]>();
  const [error, setError] = useState<string>();
  const load = useCallback(() => {
    api
      .get<KnowledgeEntry[]>('/api/knowledge')
      .then((list) => {
        setEntries(list);
        setError(undefined);
      })
      .catch((reason: unknown) => setError(errorText(reason)));
  }, []);
  useEffect(load, [load]);
  return { entries, error, load };
}

function useDocument(path: string | undefined) {
  const [doc, setDoc] = useState<KnowledgeDoc>();
  const [error, setError] = useState<string>();
  const load = useCallback(() => {
    if (!path) return;
    api
      .get<KnowledgeDoc>(`/api/knowledge/doc?path=${encodeURIComponent(path)}`)
      .then((loaded) => {
        setDoc(loaded);
        setError(undefined);
      })
      .catch((reason: unknown) => setError(errorText(reason)));
  }, [path]);
  useEffect(load, [load]);
  return { doc: doc?.path === path ? doc : undefined, error, load };
}

export function Knowledge({ id }: { id?: string }) {
  const { entries, error: listError, load: loadList } = useKnowledge();
  const path = id ?? entries?.[0]?.path;
  const { doc, error: docError, load: loadDoc } = useDocument(path);
  const { propose } = useClaudePanel();
  useAtelierEvent((event) => {
    if (event.type !== 'change' || event.what !== 'knowledge') return;
    loadList();
    loadDoc();
  });
  const current = entries?.find((entry) => entry.path === path);

  return (
    <div className="mx-auto grid max-w-6xl gap-6 p-4 md:grid-cols-[240px_1fr] md:p-6">
      <nav aria-label="Documents" className="flex flex-col gap-5">
        {listError && <p className="text-sm text-danger">{listError}</p>}
        {!entries && !listError && <Spinner />}
        {entries &&
          GROUPS.map((group) => {
            const items = entries.filter((entry) => entry.group === group);
            return (
              <div key={group}>
                <h2 className="mb-2 text-xs font-bold tracking-wide text-muted uppercase">{group}</h2>
                {items.length === 0 ? (
                  <p className="text-sm text-muted">Pas encore écrits.</p>
                ) : (
                  <ul className="flex flex-col gap-0.5">
                    {items.map((entry) => (
                      <li key={entry.path}>
                        <a
                          href={href('savoir', entry.path)}
                          title={entry.title}
                          aria-current={entry.path === path ? 'page' : undefined}
                          className={`flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm font-semibold ${
                            entry.path === path ? 'bg-brand-50 text-brand-700' : 'text-ink-soft hover:bg-ink/5'
                          }`}
                        >
                          <FileText size={15} className="shrink-0" />
                          <span className="truncate">{entry.title}</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        {entries && !entries.some((entry) => entry.group === 'Playbooks') && (
          <Button size="sm" icon={Sparkles} onClick={() => propose(WRITE_PLAYBOOKS_PROMPT)}>
            Faire écrire les playbooks
          </Button>
        )}
      </nav>
      <article className="card min-w-0 p-5 md:p-8">
        {docError && <p className="text-sm text-danger">{docError}</p>}
        {!path && entries && (
          <EmptyState icon={BookOpen} title="Aucun document">
            Les documents du projet (docs/) et les playbooks (knowledge/) apparaissent ici.
          </EmptyState>
        )}
        {path && !doc && !docError && <Spinner />}
        {doc && (
          <>
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4 text-xs text-muted">
              <span>
                {doc.path}
                {current ? ` · modifié ${ago(current.updatedAt)}` : ''}
              </span>
              {current?.editable && (
                <Button size="sm" variant="ghost" icon={Sparkles} onClick={() => propose(`Dans ${doc.path} : `)}>
                  Faire modifier par Claude
                </Button>
              )}
            </div>
            <Markdown>{doc.text}</Markdown>
          </>
        )}
      </article>
    </div>
  );
}
