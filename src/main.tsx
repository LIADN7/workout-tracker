import './styles/global.css';
import { mountApp } from './app/mountApp.tsx';
import { registerServiceWorker } from './app/registerServiceWorker.ts';

mountApp(document.getElementById('root'));
registerServiceWorker();
