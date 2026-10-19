export type ChildRoute = 'hangar' | 'builder' | 'parent' | 'preflight' | 'results' | 'activities' | 'collection' | 'appsettings';

const marker = 'wordshipRoute';

export function routeFromHistory(state: unknown): ChildRoute | undefined {
  if (!state || typeof state !== 'object') return undefined;
  const route = (state as Record<string, unknown>)[marker];
  return route === 'hangar' || route === 'builder' || route === 'parent' || route === 'preflight'
    || route === 'results' || route === 'activities' || route === 'collection' || route === 'appsettings' ? route : undefined;
}

export function routeState(route: ChildRoute): Record<string, ChildRoute> {
  return { [marker]: route };
}

export function previousRoute(_route: ChildRoute): ChildRoute {
  // These child pages are launched from the hangar; Parent has its own hold gate.
  return 'hangar';
}
