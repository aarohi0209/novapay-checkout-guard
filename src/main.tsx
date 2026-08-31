// StrictMode intentionally disabled — it causes double-mount/unmount cycles in dev
// which reset CustomerView's local result state, causing the confirmation card to flash.
// Production builds are unaffected (StrictMode is dev-only).
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <App />
);
