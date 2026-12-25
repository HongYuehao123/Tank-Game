export type ViewportMode = 'desktop' | 'mobile-portrait' | 'mobile-landscape';

export function getViewportSize(): { width: number; height: number } {
  if (typeof window === 'undefined') {
    return { width: 1024, height: 768 };
  }
  const width = window.visualViewport?.width ?? window.innerWidth;
  const height = window.visualViewport?.height ?? window.innerHeight;
  return { width, height };
}

export function isMobileViewport(): boolean {
  if (typeof window === 'undefined') return false;
  const { width, height } = getViewportSize();
  const shortSide = Math.min(width, height);
  const longSide = Math.max(width, height);
  const coarseTouch =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches &&
    window.matchMedia('(hover: none)').matches;

  return (coarseTouch && shortSide <= 900) || width <= 750 || (height <= 500 && longSide <= 960);
}

export function getViewportMode(): ViewportMode {
  if (!isMobileViewport()) return 'desktop';
  const { width, height } = getViewportSize();
  return width > height ? 'mobile-landscape' : 'mobile-portrait';
}

export function applyViewportClasses(doc: Document = document): ViewportMode {
  const mode = getViewportMode();
  doc.body.classList.toggle('mobile-mode', mode !== 'desktop');
  doc.body.classList.toggle('mobile-portrait', mode === 'mobile-portrait');
  doc.body.classList.toggle('mobile-landscape', mode === 'mobile-landscape');
  return mode;
}
