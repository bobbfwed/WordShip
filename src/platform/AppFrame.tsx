import { type ReactNode, useEffect } from 'react';
import { attachMobileViewport } from './mobileViewport';
import { MobilePlayLock } from './MobilePlayLock';

export function AppFrame({ children }: { children: ReactNode }) {
  useEffect(() => attachMobileViewport(), []);
  return <div className="app-frame" data-testid="app-frame"><MobilePlayLock>{children}</MobilePlayLock></div>;
}
