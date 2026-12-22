import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { PayPeriodInfo } from '../types';

interface PeriodSwitcherProps {
  period: PayPeriodInfo;
  onPrev: () => void;
  onNext: () => void;
  onJumpCurrent: () => void;
  compact?: boolean;
}

export function PeriodSwitcher({
  period,
  onPrev,
  onNext,
  onJumpCurrent,
  compact = false,
}: PeriodSwitcherProps) {
  return (
    <div className="flex flex-wrap items-center gap-2 sm:gap-3">
      <div className="inline-flex items-center bg-white border border-[#E4E7EC] rounded-xl">
        <button
          type="button"
          onClick={onPrev}
          aria-label="Previous pay period"
          className="tap-scale-sm min-h-[44px] min-w-[44px] flex items-center justify-center text-[#475467] hover:text-[#101828] hover:bg-[#F2F4F7] rounded-l-xl"
        >
          <ChevronLeft className="w-4 h-4" aria-hidden="true" />
        </button>
        <div className="px-3.5 py-2 border-x border-[#E4E7EC] text-center">
          <p className="font-mono text-xs sm:text-sm font-medium text-[#101828] tabular-nums whitespace-nowrap">
            {compact ? period.shortLabel : period.label}
          </p>
        </div>
        <button
          type="button"
          onClick={onNext}
          aria-label="Next pay period"
          className="tap-scale-sm min-h-[44px] min-w-[44px] flex items-center justify-center text-[#475467] hover:text-[#101828] hover:bg-[#F2F4F7] rounded-r-xl"
        >
          <ChevronRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {!period.isCurrent && (
        <button
          type="button"
          onClick={onJumpCurrent}
          className="tap-scale-sm min-h-[44px] px-3.5 text-xs font-semibold text-[#D95D1E] hover:text-[#BE4E17] hover:bg-[#FEF3E6] rounded-xl whitespace-nowrap shrink-0"
        >
          Current period
        </button>
      )}
    </div>
  );
}
