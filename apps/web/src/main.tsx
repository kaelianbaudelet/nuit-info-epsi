import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { App } from './App';
import './styles.css';

const queryClient = new QueryClient();

if (import.meta.env.DEV) {
  // Outil de débogage (console) : état du jeu et position du joueur.
  void import('./state/store').then((m) => Object.assign(window, { __musee: m }));
  void import('./state/dialogue').then((m) => Object.assign(window, { __dialogue: m }));
  void import('./state/minigame').then((m) => Object.assign(window, { __minigame: m }));
  void import('./state/auth').then((m) => Object.assign(window, { __auth: m }));
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
);
