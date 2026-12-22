import { Clock, FileSpreadsheet, Table2, Users } from 'lucide-react';
import type { AppView } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface TopNavProps {
  activeView: AppView;
  activeClockedInCount: number;
  onSelectView: (view: AppView) => void;
}

const NAV_ITEMS: { id: AppView; label: string; icon: typeof Clock }[] = [
  { id: 'clock', label: 'Clock', icon: Clock },
  { id: 'sheet', label: 'Sheet', icon: Table2 },
  { id: 'summary', label: 'Pay', icon: FileSpreadsheet },
  { id: 'crew', label: 'Crew', icon: Users },
];

export function TopNav({ activeView, activeClockedInCount, onSelectView }: TopNavProps) {
  return (
    <>
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E4E7EC] no-print">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4 sm:gap-6">
          {/* Zone 1: Single wordmark element */}
          <button
            type="button"
            onClick={() => onSelectView('clock')}
            className="tap-scale-sm font-display text-lg font-extrabold tracking-tight text-[#101828] whitespace-nowrap shrink-0"
          >
            TruckClock
          </button>

          {/* Zone 2: 4 spacious single-line tablet navigation tabs */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-1 p-1 bg-[#F2F4F7] rounded-xl"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectView(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`tap-scale-sm min-h-[40px] px-4 inline-flex items-center gap-2 rounded-lg text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-white text-[#101828] shadow-xs'
                      : 'text-[#667085] hover:text-[#101828]'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 ${active ? 'text-[#D95D1E]' : ''}`}
                    aria-hidden="true"
                  />
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Install action + quiet live count */}
          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <span className="text-xs font-medium text-[#667085] tabular-nums whitespace-nowrap">
              {activeClockedInCount === 0
                ? 'No one on'
                : `${activeClockedInCount} on clock`}
            </span>
            <PWAInstallButton variant="compact" />
          </div>
        </div>
      </header>

      {/* Phone bottom tab bar (4 large thumb-zone targets) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#E4E7EC] pb-safe no-print"
      >
        <div className="grid grid-cols-4 h-[64px]">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`tap-scale-sm flex flex-col items-center justify-center gap-1 min-h-[48px] transition-colors ${
                  active ? 'text-[#D95D1E]' : 'text-[#667085]'
                }`}
              >
                <Icon className="w-[22px] h-[22px]" strokeWidth={active ? 2.25 : 1.75} aria-hidden="true" />
                <span className="text-[11px] font-semibold whitespace-nowrap leading-none">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
