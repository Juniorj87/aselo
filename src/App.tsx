import { useEffect, useState } from 'react';
import { ContextModal } from './components/ContextModal';
import { DocsPage } from './components/DocsPage';
import { AseloApp } from './components/app/AseloApp';
import AseloLanding from './components/landing/AseloLanding';
import { applyTheme, getInitialTheme, Theme } from './components/ui/ThemeToggle';

type View = 'landing' | 'app' | 'docs';

function routeFromHash(): View {
  if (window.location.hash.startsWith('#/docs')) return 'docs';
  if (window.location.hash.startsWith('#/app')) return 'app';
  return 'landing';
}

export default function App() {
  const [modalContext, setModalContext] = useState<string | null>(null);
  const [view, setView] = useState<View>(() => routeFromHash());
  const [theme, setTheme] = useState<Theme>(() => getInitialTheme());

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const toggleTheme = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));

  useEffect(() => {
    const onHashChange = () => {
      setView(routeFromHash());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const openApp = () => {
    if (window.location.hash !== '#/app') {
      window.location.hash = '#/app';
    }
    setView('app');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const openDocs = (section?: string) => {
    const targetHash = section ? `#/docs/${section}` : '#/docs';
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    }
    setView('docs');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const openLanding = () => {
    if (window.location.hash.startsWith('#/app') || window.location.hash.startsWith('#/docs')) {
      window.history.pushState(null, '', window.location.pathname + window.location.search);
    }
    setView('landing');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleOpenModal = (context: string) => {
    if (context === 'Launch App' || context === 'ASE Market') {
      openApp();
      return;
    }
    if (context === 'Documentation') {
      openDocs();
      return;
    }
    setModalContext(context);
  };

  if (view === 'docs') {
    return <DocsPage onBack={openLanding} onOpenApp={openApp} />;
  }

  if (view === 'app') {
    return (
      <>
        <AseloApp
          onBackToSite={openLanding}
          onOpenModal={handleOpenModal}
          theme={theme}
          onToggleTheme={toggleTheme}
        />
        <ContextModal context={modalContext} onClose={() => setModalContext(null)} />
      </>
    );
  }

  return <AseloLanding onOpenApp={openApp} onOpenDocs={() => openDocs()} onOpenDocsSection={openDocs} />;
}
