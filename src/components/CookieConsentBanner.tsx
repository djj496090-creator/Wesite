import { useState } from 'react';

const CONSENT_KEY = 'obsidian_arcade_cookie_consent_v1';

interface Props {
  onOpenLegal: () => void;
}

export default function CookieConsentBanner({ onOpenLegal }: Props) {
  const [visible, setVisible] = useState(() => {
    try {
      return !localStorage.getItem(CONSENT_KEY);
    } catch {
      return false;
    }
  });

  if (!visible) return null;

  const choose = (level: 'all' | 'essential') => {
    try {
      localStorage.setItem(CONSENT_KEY, level);
    } catch {
      // ignore
    }
    setVisible(false);
  };

  return (
    <div
      role="region"
      aria-label="Cookie consent"
      className="fixed bottom-3 left-3 right-3 z-40 mx-auto max-w-4xl rounded-xl border border-white/12 bg-[#0e1218]/95 backdrop-blur-md px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
    >
      <p className="text-xs text-slate-300 leading-snug">
        We use cookies to save high scores, referral links, and policy-compliant ad preferences.{' '}
        <button
          type="button"
          onClick={onOpenLegal}
          className="text-[#22d3ee] underline underline-offset-2 hover:text-white"
        >
          Privacy Policy
        </button>
      </p>
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => choose('essential')}
          className="px-3 py-1.5 rounded-lg border border-white/15 text-xs text-slate-200 hover:bg-white/5 whitespace-nowrap shrink-0"
        >
          Essential Only
        </button>
        <button
          type="button"
          onClick={() => choose('all')}
          className="px-3.5 py-1.5 rounded-lg bg-[#a3e635] text-[#07090d] text-xs font-semibold hover:bg-[#bef264] whitespace-nowrap shrink-0"
        >
          Accept All
        </button>
      </div>
    </div>
  );
}
