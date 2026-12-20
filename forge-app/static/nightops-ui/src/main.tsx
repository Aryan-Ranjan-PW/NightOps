import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { enableTheme } from './api/context';
import './styles.css';

void enableTheme().catch(() => undefined);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
