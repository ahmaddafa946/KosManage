import { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';
import { useAuth } from '@/features/auth/AuthContext';

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export default function PwaInstallPrompt() {
  const { user, role } = useAuth();
  const [promptEvent, setPromptEvent] = useState<InstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    function handleBeforeInstallPrompt(event: Event) {
      event.preventDefault();
      setPromptEvent(event as InstallPromptEvent);
    }

    function handleInstalled() {
      setPromptEvent(null);
      setDismissed(true);
    }

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  async function install() {
    if (!promptEvent) return;
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    if (choice.outcome === 'accepted') {
      setPromptEvent(null);
      setDismissed(true);
    }
  }

  if (!user || role !== 'tenant' || !promptEvent || dismissed) return null;

  return (
    <aside
      className="fixed bottom-20 right-3 z-[60] flex max-w-[calc(100vw-1.5rem)] items-center gap-3 rounded-2xl border bg-background p-3 shadow-xl sm:bottom-5 sm:right-5"
      aria-label="Opsi instalasi KosManage"
    >
      <div className="min-w-0">
        <p className="text-sm font-semibold">Akses portal penghuni lebih cepat</p>
        <p className="text-xs text-muted-foreground">Opsional — portal tetap bisa dibuka dari browser.</p>
      </div>
      <button
        type="button"
        onClick={() => void install()}
        className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl bg-primary px-3 text-sm font-medium text-primary-foreground"
      >
        <Download className="h-4 w-4" aria-hidden="true" />
        Pasang
      </button>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-muted-foreground hover:bg-muted"
        aria-label="Tutup saran instalasi"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </aside>
  );
}
