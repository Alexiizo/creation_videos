// The Atelier's page: the live services (events, jobs, health, notifications, Claude panel), the frame, the module of
// the address (#/module/id).

import { ClaudePanel } from './claude/ClaudePanel';
import { Shell } from './layout/Shell';
import { ClaudePanelProvider, useClaudePanel } from './lib/claude-panel';
import { EventsProvider } from './lib/events';
import { HealthProvider } from './lib/health';
import { JobsProvider } from './lib/jobs';
import { type Route, useRoute } from './lib/router';
import { useSessionPart } from './lib/session';
import { ToastsProvider } from './lib/toasts';
import { Knowledge } from './modules/Knowledge';
import { Mascots } from './modules/Mascots';
import { Pilotage } from './modules/Pilotage';
import { Settings } from './modules/Settings';
import { Studio } from './modules/Studio';
import { Upcoming } from './modules/Upcoming';

function ModuleView({ route }: { route: Route }) {
  switch (route.module) {
    case 'pilotage':
      return <Pilotage />;
    case 'studio':
      return <Studio id={route.id} />;
    case 'mascottes':
      return <Mascots id={route.id} />;
    case 'savoir':
      return <Knowledge id={route.id} />;
    case 'reglages':
      return <Settings />;
    case 'radar':
    case 'projets':
    case 'prospection':
      return <Upcoming module={route.module} />;
  }
}

function Atelier() {
  const route = useRoute();
  const panel = useClaudePanel();
  useSessionPart('module', { module: route.module });
  return (
    <Shell route={route} panel={<ClaudePanel route={route} />} panelOpen={panel.open} onTogglePanel={panel.toggle}>
      <ModuleView route={route} />
    </Shell>
  );
}

export function App() {
  return (
    <ToastsProvider>
      <EventsProvider>
        <JobsProvider>
          <HealthProvider>
            <ClaudePanelProvider>
              <Atelier />
            </ClaudePanelProvider>
          </HealthProvider>
        </JobsProvider>
      </EventsProvider>
    </ToastsProvider>
  );
}
