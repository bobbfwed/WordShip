import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { CloudApp } from './app/CloudApp';
import { AppFrame } from './platform/AppFrame';
import { PwaBootstrap } from './platform/pwa/PwaSettings';
import './app/styles.css';
import './platform/app-frame.css';

createRoot(document.getElementById('root')!).render(<StrictMode><PwaBootstrap /><AppFrame><CloudApp /></AppFrame></StrictMode>);
