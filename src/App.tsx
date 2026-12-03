import { useEffect } from 'react';
import { AppPasswordGate } from './components/shared/AppPasswordGate';
import { EditorShell } from './components/shared/EditorShell';
import { ProjectBrowser } from './components/shared/ProjectBrowser';
import { useMakerStore } from './store/useMakerStore';
import { hydrateCustomFonts } from './utils/customFontVault';
import { HudSvgFilters } from './utils/hudMaterials';

export default function App() {
  const store = useMakerStore();

  useEffect(() => {
    void hydrateCustomFonts();
  }, []);

  return (
    <AppPasswordGate>
      <HudSvgFilters />
      {store.currentProject ? (
        <EditorShell store={store} />
      ) : (
        <ProjectBrowser store={store} />
      )}
    </AppPasswordGate>
  );
}

