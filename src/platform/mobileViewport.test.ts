import { describe, expect, it, vi } from 'vitest';
import { attachMobileViewport } from './mobileViewport';

function makeWindow() {
  const values = new Map<string, string>();
  const style = {
    getPropertyValue: (property: string) => values.get(property) ?? '',
    setProperty: (property: string, value: string) => { values.set(property, value); },
    removeProperty: (property: string) => { values.delete(property); },
  };
  const root = { style };
  const viewportListeners = new Map<string, EventListener[]>();
  const viewport = {
    height: 600, offsetTop: 120, offsetLeft: 4,
    addEventListener: vi.fn((type: string, listener: EventListener) => {
      viewportListeners.set(type, [...viewportListeners.get(type) ?? [], listener]);
    }),
    removeEventListener: vi.fn((type: string, listener: EventListener) => {
      viewportListeners.set(type, (viewportListeners.get(type) ?? []).filter(item => item !== listener));
    }),
    dispatch: (type: string) => viewportListeners.get(type)?.forEach(listener => listener(new Event(type))),
  };
  const listeners = new Map<string, EventListener[]>();
  const target = {
    document: { documentElement: root }, innerHeight: 800, visualViewport: viewport,
    addEventListener: vi.fn((type: string, listener: EventListener) => {
      listeners.set(type, [...listeners.get(type) ?? [], listener]);
    }),
    removeEventListener: vi.fn((type: string, listener: EventListener) => {
      listeners.set(type, (listeners.get(type) ?? []).filter(item => item !== listener));
    }),
  } as unknown as Window;
  return { root, viewport, target };
}

describe('attachMobileViewport', () => {
  it('publishes visible viewport dimensions and follows keyboard resize/scroll', () => {
    const fixture = makeWindow();
    const stop = attachMobileViewport(fixture.target);
    expect(fixture.root.style.getPropertyValue('--mobile-viewport-height')).toBe('600px');
    expect(fixture.root.style.getPropertyValue('--mobile-viewport-top')).toBe('120px');
    fixture.viewport.height = 320;
    fixture.viewport.offsetTop = 40;
    fixture.viewport.dispatch('resize');
    expect(fixture.root.style.getPropertyValue('--mobile-viewport-height')).toBe('320px');
    expect(fixture.root.style.getPropertyValue('--mobile-viewport-top')).toBe('40px');
    stop();
  });

  it('removes listeners and restores CSS values that predated the binding', () => {
    const { root, viewport, target } = makeWindow();
    root.style.setProperty('--mobile-viewport-height', '77px');
    const stop = attachMobileViewport(target);
    stop();
    expect(root.style.getPropertyValue('--mobile-viewport-height')).toBe('77px');
    expect(root.style.getPropertyValue('--mobile-viewport-top')).toBe('');
    expect(viewport.removeEventListener).toHaveBeenCalledTimes(2);
    expect(target.removeEventListener).toHaveBeenCalledTimes(2);
  });
});
