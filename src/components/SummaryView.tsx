import { useMemo, useState } from 'react';
import { Check, Copy, Download, Plus, Printer } from 'lucide-react';
import type { CrewMember, PayPeriodInfo, ShiftRecord } from '../types';
import {
  aggregateCrewPeriodSummary,
  buildPayrollSummaryText,
  buildTimesheetCsv,
  formatCurrency,
  formatHoursDecimal,
} from '../utils/timeUtils';
import { PeriodSwitcher } from './PeriodSwitcher';

interface SummaryViewProps {
  truckName: string;
  crew: CrewMember[];
  shifts: ShiftRecord[];
  period: PayPeriodInfo;
  onAddHours: () => void;
  onInspectPerson: (memberId: string) => void;
  onPrevPeriod: () => void;
  onNextPeriod: () => void;
  onJumpCurrentPeriod: () => void;
}

export function SummaryView({
  truckName,
  crew,
  shifts,
  period,
  onAddHours,
  onInspectPerson,
  onPrevPeriod,
  onNextPeriod,
  onJumpCurrentPeriod,
}: SummaryViewProps) {
  const [copied, setCopied] = useState(false);

  const summaries = useMemo(
    () => aggregateCrewPeriodSummary(crew, shifts, period.startKey),
    [crew, shifts, period.startKey],
  );

  const grandTotals = useMemo(() => {
    let week1Minutes = 0;
    let week2Minutes = 0;
    let morningMinutes = 0;
    let nightMinutes = 0;
    let totalMinutes = 0;
    let totalPay = 0;
    let hasAnyRate = false;
    let maxMemberMinutes = 0;

    for (const s of summaries) {
      week1Minutes += s.week1Minutes;
      week2Minutes += s.week2Minutes;
      morningMinutes += s.morningMinutes;
      nightMinutes += s.nightMinutes;
      totalMinutes += s.totalMinutes;
      if (s.totalMinutes > maxMemberMinutes) maxMemberMinutes = s.totalMinutes;
      if (s.estimatedPay !== null) {
        totalPay += s.estimatedPay;
        hasAnyRate = true;
      }
    }

    return {
      week1Minutes,
      week2Minutes,
      morningMinutes,
      nightMinutes,
      totalMinutes,
      totalPay,
      hasAnyRate,
      maxMemberMinutes: Math.max(maxMemberMinutes, 60),
    };
  }, [summaries]);

  const handleCopySummary = async () => {
    const text = buildPayrollSummaryText(truckName, period, summaries);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard API fallback skipped quietly
    }
  };

  const handleExportCsv = () => {
    const csv = buildTimesheetCsv(shifts, period);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `payroll-${period.startKey}-to-${period.endKey}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-6 border-b border-[#E4E7EC]">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#101828]">
            Payroll Summary
          </h1>
          <p className="mt-1.5 text-sm text-[#475467]">
            {truckName}
            <span aria-hidden="true" className="mx-2 text-[#98A2B3]">·</span>
            Time turns in <span className="font-medium text-[#101828]">{period.turnInLabel}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 no-print">
          <PeriodSwitcher
            period={period}
            onPrev={onPrevPeriod}
            onNext={onNextPeriod}
            onJumpCurrent={onJumpCurrentPeriod}
          />
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="text-xs text-[#667085]">
          Week 1: <span className="font-mono text-[#344054]">{period.week1Label}</span>
          <span aria-hidden="true" className="mx-2 text-[#98A2B3]">·</span>
          Week 2: <span className="font-mono text-[#344054]">{period.week2Label}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            onClick={onAddHours}
            disabled={crew.length === 0}
            className="tap-scale-sm inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-[#D95D1E] hover:bg-[#BE4E17] text-white text-sm font-semibold disabled:opacity-45 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Add hours
          </button>
          <button
            type="button"
            onClick={handleCopySummary}
            className="tap-scale-sm inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#101828] hover:bg-[#1D2939] text-white text-sm font-semibold whitespace-nowrap"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4" aria-hidden="true" />
                Copied summary
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" aria-hidden="true" />
                Copy summary
              </>
            )}
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="tap-scale-sm inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl border border-[#D0D5DD] bg-white hover:bg-[#F9FAFB] text-sm font-medium text-[#344054] whitespace-nowrap"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="tap-scale-sm inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl border border-[#D0D5DD] bg-white hover:bg-[#F9FAFB] text-sm font-medium text-[#344054] whitespace-nowrap"
          >
            <Printer className="w-4 h-4" aria-hidden="true" />
            Print
          </button>
        </div>
      </div>

      {/* Grand Totals Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 py-4 border-y border-[#EAECF0]">
        <div>
          <p className="text-xs font-medium text-[#667085]">Total crew hours</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#101828] tabular-nums">
            {formatHoursDecimal(grandTotals.totalMinutes)} hrs
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-[#667085]">Week 1 / Week 2</p>
          <p className="mt-1 font-mono text-lg sm:text-xl font-semibold text-[#101828] tabular-nums">
            {formatHoursDecimal(grandTotals.week1Minutes)}{' '}
            <span className="text-[#98A2B3] font-normal">/</span>{' '}
            {formatHoursDecimal(grandTotals.week2Minutes)}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-[#667085]">Morning / Night</p>
          <p className="mt-1 font-mono text-lg sm:text-xl font-semibold tabular-nums">
            <span className="text-[#B54708]">{formatHoursDecimal(grandTotals.morningMinutes)}</span>{' '}
            <span className="text-[#98A2B3] font-normal">/</span>{' '}
            <span className="text-[#344054]">{formatHoursDecimal(grandTotals.nightMinutes)}</span>
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-[#667085]">Estimated total pay</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#101828] tabular-nums">
            {grandTotals.hasAnyRate ? formatCurrency(grandTotals.totalPay) : '—'}
          </p>
        </div>
      </div>

      {/* Per-Crew Biweekly Turn-In Table */}
      <div className="overflow-x-auto bg-white border border-[#E4E7EC] rounded-xl">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[#EAECF0] text-left text-xs font-medium text-[#667085]">
              <th className="py-3.5 px-4">Crew member</th>
              <th className="py-3.5 px-4 text-right">Shifts</th>
              <th className="py-3.5 px-4 text-right">Week 1</th>
              <th className="py-3.5 px-4 text-right">Week 2</th>
              <th className="py-3.5 px-4 text-right">Morning</th>
              <th className="py-3.5 px-4 text-right">Night</th>
              <th className="py-3.5 px-4 text-right">Total hrs</th>
              <th className="py-3.5 px-4 text-right">Est. pay</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAECF0]">
            {summaries.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-10 text-center text-sm text-[#667085]">
                  No crew hours recorded for {period.label}.
                </td>
              </tr>
            ) : (
              summaries.map((row) => (
                <tr key={row.member.id} className="hover:bg-[#F9FAFB] transition-colors">
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onInspectPerson(row.member.id)}
                      className="tap-scale-sm text-left group"
                    >
                      <div className="font-semibold text-[#101828] group-hover:text-[#D95D1E]">
                        {row.member.name}
                      </div>
                      <div className="text-xs text-[#667085]">
                        {row.member.role || 'Crew'}
                        {row.hasActiveShift ? ' · Currently clocked in' : ' · Tap to adjust'}
                      </div>
                    </button>
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono text-xs text-[#475467] tabular-nums">
                    {row.shiftCount}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono text-xs text-[#344054] tabular-nums">
                    {formatHoursDecimal(row.week1Minutes)}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono text-xs text-[#344054] tabular-nums">
                    {formatHoursDecimal(row.week2Minutes)}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono text-xs text-[#B54708] tabular-nums">
                    {formatHoursDecimal(row.morningMinutes)}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono text-xs text-[#344054] tabular-nums">
                    {formatHoursDecimal(row.nightMinutes)}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono text-sm font-semibold text-[#101828] tabular-nums">
                    {formatHoursDecimal(row.totalMinutes)}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono text-xs text-[#344054] tabular-nums">
                    {row.estimatedPay !== null ? formatCurrency(row.estimatedPay) : '—'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
          {summaries.length > 0 && (
            <tfoot>
              <tr className="border-t border-[#D0D5DD] bg-[#F9FAFB] font-semibold">
                <td className="py-3.5 px-4 text-[#101828]">Total</td>
                <td className="py-3.5 px-4 text-right font-mono text-xs text-[#101828] tabular-nums">
                  {summaries.reduce((acc, r) => acc + r.shiftCount, 0)}
                </td>
                <td className="py-3.5 px-4 text-right font-mono text-xs text-[#101828] tabular-nums">
                  {formatHoursDecimal(grandTotals.week1Minutes)}
                </td>
                <td className="py-3.5 px-4 text-right font-mono text-xs text-[#101828] tabular-nums">
                  {formatHoursDecimal(grandTotals.week2Minutes)}
                </td>
                <td className="py-3.5 px-4 text-right font-mono text-xs text-[#B54708] tabular-nums">
                  {formatHoursDecimal(grandTotals.morningMinutes)}
                </td>
                <td className="py-3.5 px-4 text-right font-mono text-xs text-[#344054] tabular-nums">
                  {formatHoursDecimal(grandTotals.nightMinutes)}
                </td>
                <td className="py-3.5 px-4 text-right font-mono text-sm text-[#101828] tabular-nums">
                  {formatHoursDecimal(grandTotals.totalMinutes)}
                </td>
                <td className="py-3.5 px-4 text-right font-mono text-xs text-[#101828] tabular-nums">
                  {grandTotals.hasAnyRate ? formatCurrency(grandTotals.totalPay) : '—'}
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {/* Horizontal Morning vs Night Hours Breakdown Bars */}
      {summaries.some((s) => s.totalMinutes > 0) && (
        <section aria-labelledby="shift-split-heading" className="pt-2">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h2
              id="shift-split-heading"
              className="font-display text-base font-semibold text-[#101828]"
            >
              Morning vs. night shift hours
            </h2>
            <div className="flex items-center gap-4 text-xs text-[#475467]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#D95D1E]" aria-hidden="true" />
                Morning shift
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#334155]" aria-hidden="true" />
                Night shift
              </span>
            </div>
          </div>

          <div className="space-y-4">
            {summaries
              .filter((s) => s.totalMinutes > 0)
              .map((row) => {
                const morningPct = (row.morningMinutes / grandTotals.maxMemberMinutes) * 100;
                const nightPct = (row.nightMinutes / grandTotals.maxMemberMinutes) * 100;
                return (
                  <div key={row.member.id} className="space-y-1.5">
                    <div className="flex items-baseline justify-between text-xs">
                      <span className="font-medium text-[#101828]">{row.member.name}</span>
                      <span className="font-mono text-[#475467] tabular-nums">
                        {formatHoursDecimal(row.morningMinutes)} AM ·{' '}
                        {formatHoursDecimal(row.nightMinutes)} PM ·{' '}
                        <span className="font-semibold text-[#101828]">
                          {formatHoursDecimal(row.totalMinutes)} hrs
                        </span>
                      </span>
                    </div>
                    <div className="h-3 w-full bg-[#EAECF0] rounded-xs overflow-hidden flex">
                      {row.morningMinutes > 0 && (
                        <div
                          className="h-full bg-[#D95D1E] transition-all"
                          style={{ width: `${Math.max(morningPct, 1)}%` }}
                        />
                      )}
                      {row.nightMinutes > 0 && (
                        <div
                          className="h-full bg-[#334155] transition-all"
                          style={{ width: `${Math.max(nightPct, 1)}%` }}
                        />
                      )}
                    </div>
                  </div>
                );
              })}
          </div>
        </section>
      )}
    </div>
  );
}
