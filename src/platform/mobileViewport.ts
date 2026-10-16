/**
 * Mirrors the currently visible mobile viewport into CSS variables. The visual
 * viewport shrinks when the on-screen keyboard opens, unlike the layout
 * viewport used by `100vh` on several mobile browsers.
 *
 * Call from a page-scoped effect and invoke the returned function on cleanup.
 */
export function attachMobileViewport(target: Window = window): () => void {
  const root = target.document.documentElement;
  const viewport = target.visualViewport;
  const properties = ['--mobile-viewport-height', '--mobile-viewport-top', '--mobile-viewport-left'] as const;
  const previous = properties.map(property => root.style.getPropertyValue(property));
  const update = () => {
    root.style.setProperty(properties[0], `${viewport?.height ?? target.innerHeight}px`);
    root.style.setProperty(properties[1], `${viewport?.offsetTop ?? 0}px`);
    root.style.setProperty(properties[2], `${viewport?.offsetLeft ?? 0}px`);
  };

  update();
  target.addEventListener('resize', update);
  target.addEventListener('orientationchange', update);
  viewport?.addEventListener('resize', update);
  viewport?.addEventListener('scroll', update);

  return () => {
    target.removeEventListener('resize', update);
    target.removeEventListener('orientationchange', update);
    viewport?.removeEventListener('resize', update);
    viewport?.removeEventListener('scroll', update);
    properties.forEach((property, index) => {
      if (previous[index]) root.style.setProperty(property, previous[index]);
      else root.style.removeProperty(property);
    });
  };
}
