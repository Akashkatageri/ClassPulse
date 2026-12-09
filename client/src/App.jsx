import { createRoot } from 'react-dom/client';
import { Start } from './pages/Start.jsx';
import { HostDashboard } from './pages/HostDashboard.jsx';
import { StudentView } from './pages/StudentView.jsx';
import { PocketHost } from './pages/PocketHost.jsx';
import { ExitTicket } from './pages/ExitTicket.jsx';
import { Loading } from './components/Primitives.jsx';
import './base.css';
import './dashboard.css';
import './student.css';

// Server routes and frontend page routes use the same four-digit room format.
const route = location.pathname.match(/^\/(host|join|pocket|exit)\/([0-9]{4})\/?$/);
const pages = { host: HostDashboard, join: StudentView, pocket: PocketHost, exit: ExitTicket };
const Page = route ? pages[route[1]] : Start;
const content = route || location.pathname === '/' ? <Page code={route?.[2]} /> : <Loading error="Page not found." />;
createRoot(document.getElementById('root')).render(content);
