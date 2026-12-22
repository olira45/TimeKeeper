import { useEffect, useMemo, useState } from 'react';
import { Download, Pencil, Plus, Printer, Trash2 } from 'lucide-react';
import type { CrewMember, PayPeriodInfo, ShiftRecord } from '../types';
import {
  buildDailyHoursMatrix,
  buildDailyMatrixCsv,
  buildTimesheetCsv,
  formatCurrency,
  formatDateShort,
  formatElapsedTimer,
  formatHoursDecimal,
  formatTimeShort,
  getWeekIndexForShift,
  toDateKey,
} from '../utils/timeUtils';
import { PeriodSwitcher } from './PeriodSwitcher';

interface ManagerSheetViewProps {
  truckName: string;
  crew: CrewMember[];
  shifts: ShiftRecord[];
  period: PayPeriodInfo;
  nowMs: number;
  initialPersonId?: string | null;
  onConsumeInitialPerson?: () => void;
  onPrevPeriod: () => void;
  onNextPeriod: () => void;
  onJumpCurrentPeriod: () => void;
  onQuickAddShiftForCell: (memberId: string, dateKey: string) => void;
  onAddShift: (defaultMemberId?: string) => void;
  onEditShift: (shift: ShiftRecord) => void;
  onDeleteShift: (shift: ShiftRecord) => void;
}

type SheetMode = 'grid' | 'log';
type SheetRange = 'week1' | 'week2' | 'both';

export function ManagerSheetView({
  truckName,
  crew,
  shifts,
  period,
  nowMs,
  initialPersonId = null,
  onConsumeInitialPerson,
  onPrevPeriod,
  onNextPeriod,
  onJumpCurrentPeriod,
  onQuickAddShiftForCell,
  onAddShift,
  onEditShift,
  onDeleteShift,
}: ManagerSheetViewProps) {
  const [mode, setMode] = useState<SheetMode>('grid');
  const [range, setRange] = useState<SheetRange>('week1');
  const [selectedPersonId, setSelectedPersonId] = useState<string>('all');
  const [confirmDeleteShift, setConfirmDeleteShift] = useState<ShiftRecord | null>(null);

  useEffect(() => {
    if (initialPersonId) {
      setSelectedPersonId(initialPersonId);
      setMode('grid');
      onConsumeInitialPerson?.();
    }
  }, [initialPersonId, onConsumeInitialPerson]);

  const handleDayCellClick = (
    memberId: string,
    dateKey: string,
    shiftFilter?: 'morning' | 'night',
  ) => {
    const dayShifts = shifts.filter(
      (s) =>
        s.memberId === memberId &&
        s.payPeriodStart === period.startKey &&
        toDateKey(new Date(s.clockInMs)) === dateKey &&
        (!shiftFilter || s.shiftType === shiftFilter),
    );
    if (dayShifts.length === 1) {
      onEditShift(dayShifts[0]);
    } else if (dayShifts.length > 1) {
      setSelectedPersonId(memberId);
      setMode('log');
    } else {
      onQuickAddShiftForCell(memberId, dateKey);
    }
  };

  const matrix = useMemo(
    () =>
      buildDailyHoursMatrix(
        crew,
        shifts,
        period.startKey,
        range,
        selectedPersonId,
      ),
    [crew, shifts, period.startKey, range, selectedPersonId],
  );

  const selectedPerson = useMemo(
    () =>
      selectedPersonId === 'all'
        ? null
        : crew.find((m) => m.id === selectedPersonId) ?? null,
    [crew, selectedPersonId],
  );

  const visibleLogShifts = useMemo(() => {
    const allowedDays = new Set(matrix.days.map((d) => d.dateKey));
    return shifts
      .filter((s) => {
        if (s.payPeriodStart !== period.startKey) return false;
        if (selectedPerson && s.memberId !== selectedPerson.id) return false;
        if (!allowedDays.has(toDateKey(new Date(s.clockInMs)))) return false;
        return true;
      })
      .sort((a, b) => b.clockInMs - a.clockInMs);
  }, [shifts, period.startKey, selectedPerson, matrix.days]);

  const handleExportExcel = () => {
    const csv =
      mode === 'grid'
        ? buildDailyMatrixCsv(matrix)
        : buildTimesheetCsv(visibleLogShifts, period);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const personSlug = selectedPerson
      ? selectedPerson.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')
      : 'whole-crew';
    link.href = url;
    link.download = `hours-${mode}-${personSlug}-${period.startKey}-${range}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const singleRow = selectedPerson ? matrix.rows[0] ?? null : null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#E4E7EC]">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#101828]">
            Manager Sheet
          </h1>
          <p className="mt-1 text-sm text-[#475467]">
            {truckName}
            <span aria-hidden="true" className="mx-2 text-[#98A2B3]">·</span>
            Turns in <span className="font-medium text-[#101828]">{period.turnInLabel}</span>
          </p>
        </div>

        <div className="no-print">
          <PeriodSwitcher
            period={period}
            onPrev={onPrevPeriod}
            onNext={onNextPeriod}
            onJumpCurrent={onJumpCurrentPeriod}
          />
        </div>
      </div>

      {/* Mode Switch + Person Filter + Week Range + Actions */}
      <div className="flex flex-col gap-3 no-print">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            {/* Grid vs Shift log segmented control */}
            <div
              role="group"
              aria-label="Choose sheet view"
              className="w-full sm:w-auto grid grid-cols-2 sm:inline-flex items-center p-1 bg-[#EAECEF] rounded-xl"
            >
              <button
                type="button"
                aria-pressed={mode === 'grid'}
                onClick={() => setMode('grid')}
                className={`tap-scale-sm min-h-[40px] px-4 text-xs sm:text-sm font-semibold rounded-lg whitespace-nowrap ${
                  mode === 'grid'
                    ? 'bg-white text-[#101828] shadow-xs'
                    : 'text-[#475467] hover:text-[#101828]'
                }`}
              >
                Excel grid
              </button>
              <button
                type="button"
                aria-pressed={mode === 'log'}
                onClick={() => setMode('log')}
                className={`tap-scale-sm min-h-[40px] px-4 text-xs sm:text-sm font-semibold rounded-lg whitespace-nowrap ${
                  mode === 'log'
                    ? 'bg-white text-[#101828] shadow-xs'
                    : 'text-[#475467] hover:text-[#101828]'
                }`}
              >
                Shift log
              </button>
            </div>

            <div className="w-full sm:w-auto">
              <label htmlFor="sheet-person-filter" className="sr-only">
                Select crew member or whole crew
              </label>
              <select
                id="sheet-person-filter"
                value={selectedPersonId}
                onChange={(e) => setSelectedPersonId(e.target.value)}
                className="w-full sm:w-auto min-h-[44px] px-3.5 rounded-xl border border-[#D0D5DD] bg-white text-sm font-medium text-[#101828]"
              >
                <option value="all">Whole crew ({crew.filter((m) => m.active).length})</option>
                {[...crew]
                  .sort((a, b) => a.name.localeCompare(b.name))
                  .map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.name}
                      {member.active ? '' : ' (Archived)'}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={mode === 'grid' ? matrix.rows.length === 0 : visibleLogShifts.length === 0}
              className="tap-scale-sm inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#101828] hover:bg-[#1D2939] text-white text-sm font-semibold disabled:opacity-45 whitespace-nowrap"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => onAddShift(selectedPerson ? selectedPerson.id : undefined)}
              disabled={crew.length === 0}
              className="tap-scale-sm inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-[#D95D1E] hover:bg-[#BE4E17] text-white text-sm font-semibold disabled:opacity-45 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              Add hours
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              disabled={matrix.rows.length === 0}
              aria-label="Print sheet"
              className="tap-scale-sm inline-flex items-center justify-center min-h-[44px] min-w-[44px] px-3 rounded-xl border border-[#D0D5DD] bg-white hover:bg-[#F9FAFB] text-sm font-medium text-[#344054] disabled:opacity-45"
            >
              <Printer className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Date Range Picker */}
        <div
          role="group"
          aria-label="Choose spreadsheet date range"
          className="w-full sm:w-auto sm:self-start grid grid-cols-3 sm:inline-flex items-center p-1 bg-[#EAECEF] rounded-xl"
        >
          {(
            [
              { id: 'week1', label: `Week 1 (${period.week1Label})`, shortLabel: 'Week 1' },
              { id: 'week2', label: `Week 2 (${period.week2Label})`, shortLabel: 'Week 2' },
              { id: 'both', label: 'All 14 days', shortLabel: '14 days' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              aria-pressed={range === opt.id}
              onClick={() => setRange(opt.id)}
              className={`tap-scale-sm min-h-[38px] px-2.5 sm:px-3.5 text-xs font-semibold rounded-lg whitespace-nowrap text-center ${
                range === opt.id
                  ? 'bg-white text-[#101828] shadow-xs'
                  : 'text-[#475467] hover:text-[#101828]'
              }`}
            >
              <span className="sm:hidden">{opt.shortLabel}</span>
              <span className="hidden sm:inline">{opt.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Selected Person Contact Info Bar */}
      {selectedPerson && (
        <div className="flex flex-wrap items-center justify-between gap-3 py-3.5 px-4 bg-white border border-[#E4E7EC] rounded-2xl text-sm">
          <div>
            <p className="font-display text-base font-bold text-[#101828]">
              {selectedPerson.name}
              {selectedPerson.role ? (
                <span className="ml-2 text-xs font-normal text-[#667085]">
                  {selectedPerson.role}
                </span>
              ) : null}
            </p>
            <p className="mt-0.5 text-xs text-[#475467] flex flex-wrap items-center gap-x-2">
              <span>{selectedPerson.phone || 'No phone on file'}</span>
              <span aria-hidden="true" className="text-[#98A2B3]">·</span>
              <span>{selectedPerson.email || 'No email on file'}</span>
              {selectedPerson.hourlyRate > 0 && (
                <>
                  <span aria-hidden="true" className="text-[#98A2B3]">·</span>
                  <span className="font-mono tabular-nums">
                    {formatCurrency(selectedPerson.hourlyRate)}/hr
                  </span>
                </>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSelectedPersonId('all')}
            className="tap-scale-sm min-h-[40px] px-3 rounded-lg text-xs font-semibold text-[#D95D1E] hover:bg-[#FEF3E6] no-print"
          >
            Back to whole crew
          </button>
        </div>
      )}

      {/* Unboxed Summary Figures */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-5 py-4 border-y border-[#EAECF0]">
        <div>
          <p className="text-xs font-medium text-[#667085]">Total hours</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#101828] tabular-nums">
            {formatHoursDecimal(matrix.grandTotalMinutes)}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-[#667085]">Morning shift</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#B54708] tabular-nums">
            {formatHoursDecimal(matrix.grandMorningMinutes)}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-[#667085]">Night shift</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#344054] tabular-nums">
            {formatHoursDecimal(matrix.grandNightMinutes)}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-[#667085]">Estimated pay</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-[#101828] tabular-nums">
            {matrix.hasAnyRate ? formatCurrency(matrix.grandTotalPay) : '—'}
          </p>
        </div>
      </div>

      {/* Empty State */}
      {matrix.rows.length === 0 ? (
        <div className="bg-white border border-dashed border-[#D0D5DD] rounded-2xl p-10 text-center">
          <p className="font-display text-base font-bold text-[#101828]">
            No crew hours yet
          </p>
          <p className="mt-1.5 text-sm text-[#667085] max-w-md mx-auto">
            Once crew members check in with their name, phone, and email on the Clock screen, their hours will appear here automatically.
          </p>
        </div>
      ) : mode === 'log' ? (
        /* Full Shift Log Mode */
        <div key="sheet-log" className="animate-view-enter">
          {visibleLogShifts.length === 0 ? (
            <div className="bg-white border border-dashed border-[#D0D5DD] rounded-2xl p-8 text-center">
              <p className="text-sm text-[#667085]">
                No shifts recorded in this date range.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto bg-white border border-[#E4E7EC] rounded-2xl">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#EAECF0] text-left text-xs font-medium text-[#667085] bg-[#F9FAFB]">
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Wk</th>
                    <th className="py-3 px-4">Crew</th>
                    <th className="py-3 px-4">Shift</th>
                    <th className="py-3 px-4">In</th>
                    <th className="py-3 px-4">Out</th>
                    <th className="py-3 px-4 text-right">Hours</th>
                    <th className="py-3 px-4">Notes</th>
                    <th className="py-3 px-4 text-right no-print">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAECF0]">
                  {visibleLogShifts.map((shift) => {
                    const isActive = shift.status === 'active';
                    const weekNum = getWeekIndexForShift(shift.clockInMs, period.startKey);
                    return (
                      <tr key={shift.id} className="hover:bg-[#F9FAFB]">
                        <td className="py-3 px-4 text-[#101828] whitespace-nowrap">
                          {formatDateShort(shift.clockInMs)}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-[#667085] whitespace-nowrap">
                          W{weekNum}
                        </td>
                        <td className="py-3 px-4 font-semibold text-[#101828] whitespace-nowrap">
                          {shift.memberName}
                        </td>
                        <td className="py-3 px-4 text-[#475467] whitespace-nowrap">
                          {shift.shiftType === 'morning' ? 'Morning' : 'Night'}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-[#344054] tabular-nums whitespace-nowrap">
                          {formatTimeShort(shift.clockInMs)}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs tabular-nums whitespace-nowrap">
                          {isActive ? (
                            <span className="font-sans font-semibold text-[#15803D]">Live</span>
                          ) : (
                            <span className="text-[#344054]">{formatTimeShort(shift.clockOutMs)}</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs font-semibold text-[#101828] tabular-nums whitespace-nowrap">
                          {isActive
                            ? formatElapsedTimer(Math.max(0, nowMs - shift.clockInMs))
                            : formatHoursDecimal(shift.durationMinutes)}
                        </td>
                        <td className="py-3 px-4 text-xs text-[#667085] max-w-[180px] truncate">
                          {shift.notes || '—'}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap no-print">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onEditShift(shift)}
                              aria-label={`Edit ${shift.memberName}'s shift on ${formatDateShort(shift.clockInMs)}`}
                              className="tap-scale-sm min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-[#667085] hover:text-[#101828] hover:bg-[#F2F4F7]"
                            >
                              <Pencil className="w-4 h-4" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteShift(shift)}
                              aria-label={`Delete ${shift.memberName}'s shift on ${formatDateShort(shift.clockInMs)}`}
                              className="tap-scale-sm min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-[#667085] hover:text-[#B42318] hover:bg-[#FEF3F2]"
                            >
                              <Trash2 className="w-4 h-4" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : selectedPerson && singleRow ? (
        /* Single-Person Detailed Excel Matrix */
        <div key={`grid-${selectedPerson.id}`} className="space-y-6 animate-view-enter">
          <div className="overflow-x-auto bg-white border border-[#D0D5DD] rounded-xl">
            <table className="w-full border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[#F2F4F7] border-b border-[#D0D5DD]">
                  <th className="sticky left-0 z-10 bg-[#F2F4F7] py-2.5 px-3 text-left font-semibold text-[#101828] border-r border-[#D0D5DD] min-w-[130px]">
                    Shift type
                  </th>
                  {matrix.days.map((day) => (
                    <th
                      key={day.dateKey}
                      className="py-2 px-2.5 text-right font-medium text-[#344054] border-r border-[#E4E7EC] whitespace-nowrap min-w-[70px]"
                    >
                      <div className="text-[11px] font-semibold text-[#101828]">
                        {day.weekdayShort}
                      </div>
                      <div className="font-mono text-[11px] text-[#667085] tabular-nums">
                        {day.monthDayNumeric}
                      </div>
                    </th>
                  ))}
                  <th className="py-2.5 px-3 text-right font-semibold text-[#101828] whitespace-nowrap min-w-[80px]">
                    Total
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-[#E4E7EC]">
                  <td className="sticky left-0 z-10 bg-white py-3 px-3 font-medium text-[#B54708] border-r border-[#D0D5DD]">
                    Morning
                  </td>
                  {matrix.days.map((day) => {
                    const mins = singleRow.byDate[day.dateKey]?.morningMinutes ?? 0;
                    return (
                      <td
                        key={day.dateKey}
                        className="p-0 text-right border-r border-[#EAECF0]"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            handleDayCellClick(selectedPerson.id, day.dateKey, 'morning')
                          }
                          title={`Adjust or add morning hours for ${selectedPerson.name} on ${day.monthDayNumeric}`}
                          className="tap-scale-sm w-full min-h-[44px] px-2.5 text-right font-mono tabular-nums text-[#344054] hover:bg-[#FEF3E6]"
                        >
                          {mins > 0 ? formatHoursDecimal(mins) : <span className="text-[#D0D5DD]">—</span>}
                        </button>
                      </td>
                    );
                  })}
                  <td className="py-3 px-3 text-right font-mono font-semibold tabular-nums text-[#B54708]">
                    {formatHoursDecimal(singleRow.morningMinutes)}
                  </td>
                </tr>

                <tr className="border-b border-[#D0D5DD]">
                  <td className="sticky left-0 z-10 bg-white py-3 px-3 font-medium text-[#344054] border-r border-[#D0D5DD]">
                    Night
                  </td>
                  {matrix.days.map((day) => {
                    const mins = singleRow.byDate[day.dateKey]?.nightMinutes ?? 0;
                    return (
                      <td
                        key={day.dateKey}
                        className="p-0 text-right border-r border-[#EAECF0]"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            handleDayCellClick(selectedPerson.id, day.dateKey, 'night')
                          }
                          title={`Adjust or add night hours for ${selectedPerson.name} on ${day.monthDayNumeric}`}
                          className="tap-scale-sm w-full min-h-[44px] px-2.5 text-right font-mono tabular-nums text-[#344054] hover:bg-[#F2F4F7]"
                        >
                          {mins > 0 ? formatHoursDecimal(mins) : <span className="text-[#D0D5DD]">—</span>}
                        </button>
                      </td>
                    );
                  })}
                  <td className="py-3 px-3 text-right font-mono font-semibold tabular-nums text-[#344054]">
                    {formatHoursDecimal(singleRow.nightMinutes)}
                  </td>
                </tr>

                <tr className="bg-[#F9FAFB] font-semibold">
                  <td className="sticky left-0 z-10 bg-[#F9FAFB] py-3 px-3 text-[#101828] border-r border-[#D0D5DD]">
                    Daily total
                  </td>
                  {matrix.days.map((day) => {
                    const cell = singleRow.byDate[day.dateKey];
                    const mins = cell?.totalMinutes ?? 0;
                    return (
                      <td key={day.dateKey} className="p-0 text-right border-r border-[#E4E7EC]">
                        <button
                          type="button"
                          onClick={() => handleDayCellClick(selectedPerson.id, day.dateKey)}
                          title={`Adjust or add hours for ${selectedPerson.name} on ${day.monthDayNumeric}`}
                          className="tap-scale-sm w-full min-h-[46px] px-2.5 text-right font-mono tabular-nums text-[#101828] hover:bg-[#FEF3E6]"
                        >
                          {mins > 0 ? (
                            formatHoursDecimal(mins)
                          ) : cell?.hasActiveShift ? (
                            <span className="text-[#15803D] font-sans text-[11px]">Live</span>
                          ) : (
                            <span className="text-[#D0D5DD]">—</span>
                          )}
                        </button>
                      </td>
                    );
                  })}
                  <td className="py-3 px-3 text-right font-mono text-sm font-bold tabular-nums text-[#101828]">
                    {formatHoursDecimal(singleRow.totalMinutes)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <section aria-labelledby="person-punches-heading">
            <h2
              id="person-punches-heading"
              className="font-display text-base font-semibold text-[#101828] mb-3"
            >
              Shift log for {selectedPerson.name}
            </h2>
            {visibleLogShifts.length === 0 ? (
              <p className="text-sm text-[#667085]">
                No shifts in this date range. Tap any day cell above to log one.
              </p>
            ) : (
              <div className="overflow-x-auto bg-white border border-[#E4E7EC] rounded-2xl">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[#EAECF0] text-left text-xs font-medium text-[#667085] bg-[#F9FAFB]">
                      <th className="py-2.5 px-4">Date</th>
                      <th className="py-2.5 px-4">Shift</th>
                      <th className="py-2.5 px-4">In</th>
                      <th className="py-2.5 px-4">Out</th>
                      <th className="py-2.5 px-4 text-right">Hours</th>
                      <th className="py-2.5 px-4 text-right no-print">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EAECF0]">
                    {visibleLogShifts.map((shift) => (
                      <tr key={shift.id} className="hover:bg-[#F9FAFB]">
                        <td className="py-2.5 px-4 whitespace-nowrap text-[#101828]">
                          {formatDateShort(shift.clockInMs)}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap text-[#475467]">
                          {shift.shiftType === 'morning' ? 'Morning' : 'Night'}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-xs tabular-nums whitespace-nowrap text-[#344054]">
                          {formatTimeShort(shift.clockInMs)}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-xs tabular-nums whitespace-nowrap">
                          {shift.status === 'active' ? (
                            <span className="font-sans font-semibold text-[#15803D]">Live</span>
                          ) : (
                            <span className="text-[#344054]">{formatTimeShort(shift.clockOutMs)}</span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-xs font-semibold tabular-nums text-[#101828]">
                          {shift.status === 'active'
                            ? '—'
                            : formatHoursDecimal(shift.durationMinutes)}
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap no-print">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onEditShift(shift)}
                              aria-label={`Edit shift on ${formatDateShort(shift.clockInMs)}`}
                              className="tap-scale-sm min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-xl text-[#667085] hover:text-[#101828] hover:bg-[#F2F4F7]"
                            >
                              <Pencil className="w-4 h-4" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteShift(shift)}
                              aria-label={`Delete shift on ${formatDateShort(shift.clockInMs)}`}
                              className="tap-scale-sm min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-xl text-[#667085] hover:text-[#B42318] hover:bg-[#FEF3F2]"
                            >
                              <Trash2 className="w-4 h-4" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      ) : (
        /* Whole Crew Excel Matrix */
        <div key="grid-all" className="space-y-2 animate-view-enter">
          <p className="text-xs text-[#667085] no-print">
            Tap a name for their personal timecard, or tap any day cell to add or edit hours.
          </p>
          <div className="overflow-x-auto bg-white border border-[#D0D5DD] rounded-xl">
            <table className="w-full border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[#F2F4F7] border-b border-[#D0D5DD]">
                  <th className="sticky left-0 z-10 bg-[#F2F4F7] py-2.5 px-3.5 text-left font-semibold text-[#101828] border-r border-[#D0D5DD] min-w-[164px]">
                    Crew member
                  </th>
                  {matrix.days.map((day) => (
                    <th
                      key={day.dateKey}
                      className="py-2 px-2 text-right font-medium text-[#344054] border-r border-[#E4E7EC] whitespace-nowrap min-w-[66px]"
                    >
                      <div className="text-[11px] font-semibold text-[#101828]">
                        {day.weekdayShort}
                      </div>
                      <div className="font-mono text-[11px] text-[#667085] tabular-nums">
                        {day.monthDayNumeric}
                      </div>
                    </th>
                  ))}
                  <th className="py-2.5 px-2.5 text-right font-semibold text-[#B54708] border-r border-[#E4E7EC] whitespace-nowrap min-w-[64px]">
                    AM
                  </th>
                  <th className="py-2.5 px-2.5 text-right font-semibold text-[#344054] border-r border-[#E4E7EC] whitespace-nowrap min-w-[64px]">
                    PM
                  </th>
                  <th className="py-2.5 px-3 text-right font-semibold text-[#101828] border-r border-[#E4E7EC] whitespace-nowrap min-w-[74px]">
                    Total
                  </th>
                  <th className="py-2.5 px-3 text-right font-semibold text-[#101828] whitespace-nowrap min-w-[82px]">
                    Est. pay
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC]">
                {matrix.rows.map((row) => (
                  <tr key={row.member.id} className="hover:bg-[#F9FAFB]">
                    <td className="sticky left-0 z-10 bg-white py-2 px-3.5 border-r border-[#D0D5DD] whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setSelectedPersonId(row.member.id)}
                        className="tap-scale-sm text-left min-h-[42px] flex flex-col justify-center"
                      >
                        <span className="font-semibold text-[#101828] hover:text-[#D95D1E]">
                          {row.member.name}
                        </span>
                        <span className="text-[11px] text-[#667085]">
                          {row.member.phone || row.member.role || 'Crew'}
                        </span>
                      </button>
                    </td>
                    {matrix.days.map((day) => {
                      const cell = row.byDate[day.dateKey];
                      const mins = cell?.totalMinutes ?? 0;
                      return (
                        <td key={day.dateKey} className="p-0 border-r border-[#EAECF0] text-right">
                          <button
                            type="button"
                            onClick={() => handleDayCellClick(row.member.id, day.dateKey)}
                            title={`Adjust or add hours for ${row.member.name} on ${day.monthDayNumeric}`}
                            className="tap-scale-sm w-full min-h-[48px] px-2 text-right font-mono text-xs tabular-nums hover:bg-[#FEF3E6]"
                          >
                            {mins > 0 ? (
                              <span className="font-medium text-[#101828]">
                                {formatHoursDecimal(mins)}
                              </span>
                            ) : cell?.hasActiveShift ? (
                              <span className="font-sans font-semibold text-[#15803D]">Live</span>
                            ) : (
                              <span className="text-[#D0D5DD]">—</span>
                            )}
                          </button>
                        </td>
                      );
                    })}
                    <td className="py-2.5 px-2.5 text-right font-mono text-xs tabular-nums text-[#B54708] border-r border-[#EAECF0]">
                      {formatHoursDecimal(row.morningMinutes)}
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono text-xs tabular-nums text-[#344054] border-r border-[#EAECF0]">
                      {formatHoursDecimal(row.nightMinutes)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-xs sm:text-sm font-bold tabular-nums text-[#101828] border-r border-[#EAECF0]">
                      {formatHoursDecimal(row.totalMinutes)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-xs tabular-nums text-[#344054]">
                      {row.estimatedPay !== null ? formatCurrency(row.estimatedPay) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-[#F2F4F7] border-t-2 border-[#D0D5DD] font-semibold">
                  <td className="sticky left-0 z-10 bg-[#F2F4F7] py-3 px-3.5 text-[#101828] border-r border-[#D0D5DD]">
                    Total
                  </td>
                  {matrix.days.map((day) => {
                    const mins = matrix.columnTotals[day.dateKey] ?? 0;
                    return (
                      <td
                        key={day.dateKey}
                        className="py-3 px-2 text-right font-mono text-xs tabular-nums text-[#101828] border-r border-[#E4E7EC]"
                      >
                        {mins > 0 ? formatHoursDecimal(mins) : '0.00'}
                      </td>
                    );
                  })}
                  <td className="py-3 px-2.5 text-right font-mono text-xs tabular-nums text-[#B54708] border-r border-[#E4E7EC]">
                    {formatHoursDecimal(matrix.grandMorningMinutes)}
                  </td>
                  <td className="py-3 px-2.5 text-right font-mono text-xs tabular-nums text-[#344054] border-r border-[#E4E7EC]">
                    {formatHoursDecimal(matrix.grandNightMinutes)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-sm font-bold tabular-nums text-[#101828] border-r border-[#E4E7EC]">
                    {formatHoursDecimal(matrix.grandTotalMinutes)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-xs font-bold tabular-nums text-[#101828]">
                    {matrix.hasAnyRate ? formatCurrency(matrix.grandTotalPay) : '—'}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* Delete Shift Confirmation Sheet */}
      {confirmDeleteShift && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#101828]/45 backdrop-blur-[2px] sm:p-4 animate-backdrop-fade"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmDeleteShift(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-shift-title"
            className="w-full max-w-sm bg-white border border-[#E4E7EC] rounded-t-3xl sm:rounded-3xl shadow-xl p-6 pb-safe animate-sheet-rise"
          >
            <h2 id="delete-shift-title" className="font-display text-lg font-bold text-[#101828]">
              Delete shift?
            </h2>
            <p className="mt-2 text-sm text-[#475467]">
              Remove {confirmDeleteShift.memberName}&apos;s{' '}
              {confirmDeleteShift.shiftType === 'morning' ? 'morning' : 'night'} shift from{' '}
              {formatDateShort(confirmDeleteShift.clockInMs)}?
            </p>
            <div className="mt-6 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setConfirmDeleteShift(null)}
                className="tap-scale min-h-[48px] px-4 rounded-xl bg-[#F2F4F7] hover:bg-[#E4E7EC] text-sm font-semibold text-[#344054]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteShift(confirmDeleteShift);
                  setConfirmDeleteShift(null);
                }}
                className="tap-scale min-h-[48px] px-4 rounded-xl bg-[#D92D20] hover:bg-[#B42318] text-white text-sm font-semibold"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
