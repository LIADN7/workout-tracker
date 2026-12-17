import './styles/global.css';
import { createServices, startServices } from './app/createServices.ts';
import { mountApp } from './app/mountApp.tsx';
import { registerServiceWorker } from './app/registerServiceWorker.ts';

const services = createServices();
mountApp(document.getElementById('root'), services);
startServices(services);
registerServiceWorker();
