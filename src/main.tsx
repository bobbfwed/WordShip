import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { CloudApp } from './app/CloudApp';
import { PwaBootstrap } from './platform/pwa/PwaSettings';
import './app/styles.css';

createRoot(document.getElementById('root')!).render(<StrictMode><PwaBootstrap /><CloudApp /></StrictMode>);
