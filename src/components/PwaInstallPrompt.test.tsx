import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import PwaInstallPrompt from './PwaInstallPrompt';

vi.mock('@/features/auth/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'tenant-1' } }),
}));

describe('PwaInstallPrompt', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('does not show an install prompt until the browser offers one', () => {
    render(<PwaInstallPrompt />);
    expect(screen.queryByRole('button', { name: 'Pasang' })).not.toBeInTheDocument();
  });

  it('offers optional installation and invokes the browser prompt', async () => {
    const prompt = vi.fn().mockResolvedValue(undefined);
    const userChoice = Promise.resolve({ outcome: 'accepted' as const, platform: 'web' });
    const event = new Event('beforeinstallprompt') as Event & {
      prompt: () => Promise<void>;
      userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
    };
    event.prompt = prompt;
    event.userChoice = userChoice;

    render(<PwaInstallPrompt />);
    fireEvent(window, event);

    const installButton = await screen.findByRole('button', { name: 'Pasang' });
    fireEvent.click(installButton);
    expect(prompt).toHaveBeenCalledTimes(1);
  });
});
