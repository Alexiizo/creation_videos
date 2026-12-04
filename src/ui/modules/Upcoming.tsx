// The modules of later phases (Radar, Projets, Prospection): honest about what they will do and when, and what Claude
// can already do in the meantime from the panel.

import { Sparkles } from 'lucide-react';
import type { Module } from '../../shared/schemas/session';
import { Badge, Button } from '../components/ui';
import { useClaudePanel } from '../lib/claude-panel';
import { MODULE_INFO } from '../modules';

type UpcomingModule = Extract<Module, 'radar' | 'projets' | 'prospection'>;

interface Plan {
  /** What the module will do (docs/FEUILLE-DE-ROUTE.md, the phases). */
  will: string[];
  /** What Claude can already do from the panel. */
  meanwhile: string;
  prompt: string;
}

const PLANS: Record<UpcomingModule, Plan> = {
  radar: {
    will: [
      '« Chercher des opportunités » (thème libre ou non) : Claude fouille le web, les forums et les avis des concurrents.',
      'Des fiches notées par l’outil (jamais par le modèle), chaque preuve avec son lien.',
      'Garder, écarter, ou en faire un projet d’un clic.',
    ],
    meanwhile: 'Claude peut déjà chercher et écrire une première liste d’opportunités, sources à l’appui.',
    prompt:
      'Cherche 5 idées d’apps que des gens paient déjà ou réclament, montrables en 3 secondes de vidéo, faisables par toi en quelques semaines. Pour chacune : la douleur (avec des citations sourcées de vrais utilisateurs), qui paie et combien (prix des concurrents), l’angle vidéo, et une note sur 100 justifiée. Suis docs/VISION.md.',
  },
  projets: {
    will: [
      'Le dossier produit de chaque app, écrit par Claude : problème, cible, offre, prix, preuves.',
      'Le kit de construction : le CLAUDE.md de l’app et ses phases avec leurs critères vérifiables.',
      '« Lancer la phase » : Claude construit dans le dossier de l’app, l’Atelier vérifie (build, tests, captures).',
    ],
    meanwhile: 'Claude peut déjà rédiger un dossier produit à partir d’une idée.',
    prompt:
      'À partir de cette idée, écris le dossier produit (problème prouvé, cible, promesse, fonctionnalités du premier jour, prix, concurrents, angle vidéo, risques) en suivant docs/VISION.md : ',
  },
  prospection: {
    will: [
      'Des campagnes : le client idéal, des prospects trouvés et qualifiés par Claude, des messages personnalisés.',
      'Des envois dans les plafonds, les réponses lues, l’opposition toujours respectée.',
      'La conformité CNIL contrôlée par l’outil (identité, lien d’opposition, liste d’opposition, durée de conservation).',
    ],
    meanwhile: 'Claude peut déjà préparer le profil du client idéal et les règles de conformité, sans rien envoyer.',
    prompt:
      'Prépare la prospection B2B d’une app (sans rien envoyer) : profil du client idéal, où trouver ces entreprises, un premier message court et personnalisable, et la check-list de conformité CNIL (prospection B2B en opposition). L’app : ',
  },
};

export function Upcoming({ module }: { module: UpcomingModule }) {
  const info = MODULE_INFO[module];
  const plan = PLANS[module];
  const { propose } = useClaudePanel();
  const Icon = info.icon;
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 p-4 md:p-6">
      <section className="card flex flex-col gap-4 p-6">
        <div className="flex items-center gap-3">
          <span className="rounded-xl bg-brand-50 p-2.5 text-brand-600">
            <Icon size={22} />
          </span>
          <div>
            <h2 className="text-xl font-black">{info.label}</h2>
            <p className="text-sm text-muted">{info.description}</p>
          </div>
          {info.phase && (
            <span className="ml-auto">
              <Badge tone="brand">arrive en {info.phase}</Badge>
            </span>
          )}
        </div>
        <div>
          <h3 className="mb-2 text-sm font-extrabold">Ce que ce module fera</h3>
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-ink-soft">
            {plan.will.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      </section>
      <section className="card flex flex-col items-start gap-3 p-6">
        <h3 className="font-extrabold">En attendant</h3>
        <p className="text-sm text-ink-soft">{plan.meanwhile}</p>
        <Button variant="primary" icon={Sparkles} onClick={() => propose(plan.prompt)}>
          Préparer la demande à Claude
        </Button>
      </section>
    </div>
  );
}
