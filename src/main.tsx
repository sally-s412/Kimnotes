import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import '@fontsource/noto-sans-kr/400.css';
import '@fontsource/noto-sans-kr/600.css';
import '@fontsource/noto-serif/400.css';
import '@fontsource/noto-serif/400-italic.css';
import '@fontsource/noto-serif/700.css';
import '@fontsource/playfair-display/500.css';
import '@fontsource/playfair-display/500-italic.css';
import '@fontsource/playfair-display/700.css';
import '@fontsource/patrick-hand/400.css';
import '@fontsource/dancing-script/600.css';
import './styles/app.css';
import './styles/editor.css';
import './styles/doc.css';
import App from './App';
import { initApp, t, toast } from './lib/store';
import { registerSW } from 'virtual:pwa-register';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

void initApp().catch((e) => {
  console.error(e);
  const root = document.getElementById('root')!;
  root.innerHTML = '';
  const box = document.createElement('div');
  box.className = 'fatal';
  box.setAttribute('role', 'alert');
  box.textContent = `KimNotes không thể mở cơ sở dữ liệu trên thiết bị (${(e as Error)?.message ?? e}). Hãy tắt chế độ duyệt riêng tư hoặc giải phóng dung lượng rồi tải lại.`;
  root.appendChild(box);
});

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const update = registerSW({
    onNeedRefresh() {
      toast(t('updateReady'), 'info', { label: t('reload'), run: () => void update(true) });
    },
    onOfflineReady() {
      toast(t('offlineReady'), 'success');
    },
  });
}
