import { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';
import { t } from '@/i18n/it';

export function useOnline(): boolean {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);
  return online;
}

export function OfflineBanner() {
  const online = useOnline();
  if (online) return null;
  return (
    <div className="flex items-center justify-center gap-2 border-b border-warning/25 bg-warning/10 px-4 py-2 text-[12px] font-medium text-warning">
      <WifiOff className="h-3.5 w-3.5" />
      {t('offline.title')} — {t('offline.cachedNote')}
    </div>
  );
}
