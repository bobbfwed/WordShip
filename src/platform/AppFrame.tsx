import { type ReactNode, useEffect } from 'react';
import { attachMobileViewport } from './mobileViewport';

export function AppFrame({ children }: { children: ReactNode }) {
  useEffect(() => attachMobileViewport(), []);
  return <div className="app-frame" data-testid="app-frame">{children}</div>;
}
