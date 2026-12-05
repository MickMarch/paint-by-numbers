import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { APP_CHANNEL } from './channel';
import { ChannelBanner } from './components/ChannelBanner';
import { UpdateToast } from './components/UpdateToast';
import { applyTheme, savedTheme } from './theme';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('Root element missing');
document.documentElement.dataset.channel = APP_CHANNEL;
applyTheme(savedTheme());

createRoot(root).render(
  <StrictMode>
    <ChannelBanner />
    <App />
    <UpdateToast />
  </StrictMode>,
);
