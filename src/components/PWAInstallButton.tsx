import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'full';
}

export function PWAInstallButton({ variant = 'compact' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, isFileProtocol, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Hide when already installed as a standalone app or opened directly from a local file
  if (isInstalled || isFileProtocol) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      {variant === 'compact' ? (
        <button
          type="button"
          onClick={handleClick}
          aria-label="Install TruckClock app"
          className="tap-scale-sm min-h-[38px] px-3 rounded-lg bg-[#FEF3E6] hover:bg-[#FDE4C8] border border-[#D95D1E]/30 inline-flex items-center gap-1.5 text-xs font-semibold text-[#B54708] whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Install</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          className="tap-scale min-h-[48px] px-5 rounded-xl bg-[#D95D1E] hover:bg-[#BE4E17] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap"
        >
          <Download className="w-4 h-4" aria-hidden="true" />
          {isInstallable ? 'Install TruckClock' : 'Add to home screen'}
        </button>
      )}

      {showGuide &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#101828]/45 backdrop-blur-[2px] sm:p-4 animate-backdrop-fade"
            role="presentation"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowGuide(false);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="install-guide-title"
              className="w-full max-w-md bg-white border border-[#E4E7EC] rounded-t-3xl sm:rounded-3xl shadow-xl p-6 pb-safe animate-sheet-rise"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2
                    id="install-guide-title"
                    className="font-display text-lg font-bold text-[#101828]"
                  >
                    Install TruckClock offline
                  </h2>
                  <p className="mt-1 text-xs text-[#667085]">
                    Run TruckClock full-screen on your phone or tablet without internet.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="Close install instructions"
                  className="tap-scale-sm min-h-[40px] min-w-[40px] -mt-1 -mr-1 flex items-center justify-center rounded-xl text-[#667085] hover:bg-[#F2F4F7]"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>

              {isIOS ? (
                <ol className="mt-5 space-y-3 text-sm text-[#344054]">
                  <li className="flex items-start gap-3">
                    <span className="w-6 h-6 rounded-full bg-[#FEF3E6] text-[#B54708] text-xs font-bold flex items-center justify-center shrink-0">
                      1
                    </span>
                    <span>
                      Tap the <strong className="inline-flex items-center gap-1"><Share className="w-3.5 h-3.5 inline" aria-hidden="true" /> Share</strong> button in Safari&apos;s toolbar.
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="w-6 h-6 rounded-full bg-[#FEF3E6] text-[#B54708] text-xs font-bold flex items-center justify-center shrink-0">
                      2
                    </span>
                    <span>
                      Scroll down and tap <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.
                    </span>
                  </li>
                </ol>
              ) : (
                <ol className="mt-5 space-y-3 text-sm text-[#344054]">
                  <li className="flex items-start gap-3">
                    <span className="w-6 h-6 rounded-full bg-[#FEF3E6] text-[#B54708] text-xs font-bold flex items-center justify-center shrink-0">
                      1
                    </span>
                    <span>
                      Open your browser menu (three dots in Chrome or Edge on tablet/phone).
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="w-6 h-6 rounded-full bg-[#FEF3E6] text-[#B54708] text-xs font-bold flex items-center justify-center shrink-0">
                      2
                    </span>
                    <span>
                      Tap <strong>Install app</strong> or <strong>Add to Home screen</strong> so it stays available offline.
                    </span>
                  </li>
                </ol>
              )}

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="tap-scale mt-6 w-full min-h-[48px] px-4 rounded-xl bg-[#101828] hover:bg-[#1D2939] text-white text-sm font-semibold"
              >
                Got it
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
