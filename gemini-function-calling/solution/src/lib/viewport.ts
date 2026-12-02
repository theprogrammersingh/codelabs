// Keeps the app frame pinned to the screen: the page itself never scrolls, only each screen inside it.
// Concept: mobile browsers move the page for the keyboard and the address bar; an app shell must not move.
import { useEffect } from 'react';

// While the app frame is showing, the page can't scroll (tokens.css: .app-shell). The setup screen
// before it is a normal page, so it still scrolls.
export function useFixedShell(active: boolean) {
  useEffect(() => {
    document.documentElement.classList.toggle('app-shell', active);
    if (!active) return;
    const viewport = window.visualViewport;
    // iOS scrolls the page up to make room for the keyboard and sometimes leaves it there after the
    // keyboard closes, which pushes the tab bar off the bottom. Put it back once the keyboard is gone.
    const settle = () => {
      const keyboardOpen = viewport && viewport.height < window.innerHeight - 100;
      if (!keyboardOpen && window.scrollY !== 0) window.scrollTo(0, 0);
    };
    viewport?.addEventListener('resize', settle);
    window.addEventListener('focusout', settle);
    return () => {
      document.documentElement.classList.remove('app-shell');
      viewport?.removeEventListener('resize', settle);
      window.removeEventListener('focusout', settle);
    };
  }, [active]);
}
