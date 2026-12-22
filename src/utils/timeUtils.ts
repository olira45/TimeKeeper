import {
  DEFAULT_PAY_PERIOD_ANCHOR,
  VALIDATION_LIMITS,
  type ColorKey,
  type CrewMember,
  type CrewPeriodSummary,
  type PayPeriodInfo,
  type ShiftRecord,
  type ShiftType,
} from '../types';

const MS_PER_DAY = 86_400_000;
const DAYS_PER_PERIOD = 14;

/**
 * Parse a YYYY-MM-DD calendar date key into a local-timezone Date at noon
 * (noon avoids DST midnight transitions when adding/subtracting days).
 */
export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1, 12, 0, 0, 0);
}

/**
 * Format a Date into a local YYYY-MM-DD calendar key.
 */
export function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Add calendar days to a YYYY-MM-DD key without DST drift.
 */
export function addDays(dateKey: string, days: number): string {
  const date = parseDateKey(dateKey);
  date.setDate(date.getDate() + days);
  return toDateKey(date);
}

/**
 * Whole calendar days between two YYYY-MM-DD keys (target - base).
 */
export function diffDays(baseDateKey: string, targetDateKey: string): number {
  const baseUtc = Date.UTC(
    Number(baseDateKey.slice(0, 4)),
    Number(baseDateKey.slice(5, 7)) - 1,
    Number(baseDateKey.slice(8, 10)),
  );
  const targetUtc = Date.UTC(
    Number(targetDateKey.slice(0, 4)),
    Number(targetDateKey.slice(5, 7)) - 1,
    Number(targetDateKey.slice(8, 10)),
  );
  return Math.round((targetUtc - baseUtc) / MS_PER_DAY);
}

/**
 * Format a YYYY-MM-DD key as 'Dec 17'.
 */
export function formatMonthDay(dateKey: string): string {
  const date = parseDateKey(dateKey);
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/**
 * Format a YYYY-MM-DD key as 'Thu, Dec 31'.
 */
export function formatWeekdayMonthDay(dateKey: string): string {
  const date = parseDateKey(dateKey);
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

/**
 * Format a YYYY-MM-DD key range as 'Dec 17 – Dec 31, 2026' or
 * 'Dec 31, 2026 – Jan 14, 2027' when spanning years.
 */
export function formatPeriodLabel(startKey: string, endKey: string): string {
  const startYear = startKey.slice(0, 4);
  const endYear = endKey.slice(0, 4);
  if (startYear === endYear) {
    return `${formatMonthDay(startKey)} – ${formatMonthDay(endKey)}, ${endYear}`;
  }
  return `${formatMonthDay(startKey)}, ${startYear} – ${formatMonthDay(endKey)}, ${endYear}`;
}

/**
 * Determine the biweekly Thursday pay-period start key containing `targetDateKey`.
 * Anchored on `anchorDateKey` (default Thursday 2026-12-17).
 * Shifts on 2026-12-17 through 2026-12-30 belong to the 2026-12-17 period;
 * 2026-12-31 begins the next 14-day period.
 */
export function getPayPeriodStartKey(
  anchorDateKey: string = DEFAULT_PAY_PERIOD_ANCHOR,
  targetDateKey: string,
): string {
  const delta = diffDays(anchorDateKey, targetDateKey);
  const periodOffset = Math.floor(delta / DAYS_PER_PERIOD);
  return addDays(anchorDateKey, periodOffset * DAYS_PER_PERIOD);
}

/**
 * Build full PayPeriodInfo from a period start key.
 */
export function buildPayPeriodInfo(
  startKey: string,
  nowDateKey: string = toDateKey(new Date()),
  anchorDateKey: string = DEFAULT_PAY_PERIOD_ANCHOR,
): PayPeriodInfo {
  const endKey = addDays(startKey, DAYS_PER_PERIOD);
  const lastWorkDayKey = addDays(startKey, DAYS_PER_PERIOD - 1);
  const week1StartKey = startKey;
  const week1EndKey = addDays(startKey, 6);
  const week2StartKey = addDays(startKey, 7);
  const week2EndKey = addDays(startKey, 13);
  const currentStartKey = getPayPeriodStartKey(anchorDateKey, nowDateKey);

  return {
    startKey,
    endKey,
    lastWorkDayKey,
    week1StartKey,
    week1EndKey,
    week2StartKey,
    week2EndKey,
    label: formatPeriodLabel(startKey, endKey),
    shortLabel: `${formatMonthDay(startKey)} – ${formatMonthDay(endKey)}`,
    week1Label: `${formatMonthDay(week1StartKey)} – ${formatMonthDay(week1EndKey)}`,
    week2Label: `${formatMonthDay(week2StartKey)} – ${formatMonthDay(week2EndKey)}`,
    turnInLabel: formatWeekdayMonthDay(endKey),
    isCurrent: startKey === currentStartKey,
  };
}

/**
 * Shift a period start key forward or backward by `deltaPeriods` biweekly cycles.
 */
export function shiftPayPeriodStart(startKey: string, deltaPeriods: number): string {
  return addDays(startKey, deltaPeriods * DAYS_PER_PERIOD);
}

/**
 * Return the day-of-week index (0 = Sun ... 4 = Thu ... 6 = Sat) for a YYYY-MM-DD key.
 */
export function isThursday(dateKey: string): boolean {
  return parseDateKey(dateKey).getDay() === 4;
}

/**
 * Determine whether a shift timestamp falls in Week 1 (days 0–6) or Week 2 (days 7–13).
 */
export function getWeekIndexForShift(clockInMs: number, periodStartKey: string): 1 | 2 {
  const shiftDateKey = toDateKey(new Date(clockInMs));
  const delta = diffDays(periodStartKey, shiftDateKey);
  return delta >= 7 ? 2 : 1;
}

/**
 * Suggest morning shift before 2:00 PM (14:00), night shift at or after 2:00 PM.
 */
export function suggestShiftType(date: Date = new Date()): ShiftType {
  return date.getHours() < 14 ? 'morning' : 'night';
}

/**
 * Compute shift duration in whole minutes (rounded to nearest minute, clamped 0..1440).
 */
export function computeDurationMinutes(clockInMs: number, clockOutMs: number): number {
  if (clockOutMs <= clockInMs) return 0;
  const rawMinutes = Math.round((clockOutMs - clockInMs) / 60_000);
  return Math.min(VALIDATION_LIMITS.maxShiftMinutes, Math.max(0, rawMinutes));
}

/**
 * Format elapsed milliseconds as HH:MM:SS for the live running shift clock.
 */
export function formatElapsedTimer(elapsedMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(elapsedMs / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [
    String(hours).padStart(2, '0'),
    String(minutes).padStart(2, '0'),
    String(seconds).padStart(2, '0'),
  ].join(':');
}

/**
 * Format minutes as decimal hours string, e.g. 390 -> '6.50'.
 */
export function formatHoursDecimal(minutes: number): string {
  return (Math.max(0, minutes) / 60).toFixed(2);
}

/**
 * Format minutes as compact human duration, e.g. 390 -> '6h 30m', 45 -> '45m'.
 */
export function formatHoursHuman(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

/**
 * Format a dollar amount with thousands separators, e.g. 1208.75 -> '$1,208.75'.
 */
export function formatCurrency(amount: number): string {
  return `$${amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * Format a millisecond timestamp as '6:05 AM'.
 */
export function formatTimeShort(ms: number): string {
  return new Date(ms).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

/**
 * Format a millisecond timestamp as 'Tue, Dec 22'.
 */
export function formatDateShort(ms: number): string {
  return new Date(ms).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

/**
 * Convert a millisecond timestamp into a value suitable for `<input type="datetime-local">`.
 */
export function toDateTimeLocalValue(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${day}T${hh}:${mm}`;
}

/**
 * Parse a `<input type="datetime-local">` value in local time to epoch ms.
 */
export function fromDateTimeLocalValue(value: string): number | null {
  if (!value || !value.includes('T')) return null;
  const [datePart, timePart] = value.split('T');
  const [y, m, d] = datePart.split('-').map(Number);
  const [hh, mm] = timePart.split(':').map(Number);
  if ([y, m, d, hh, mm].some((n) => Number.isNaN(n))) return null;
  return new Date(y, m - 1, d, hh, mm, 0, 0).getTime();
}

/**
 * Aggregate completed shifts within a given pay period per crew member.
 */
export function aggregateCrewPeriodSummary(
  crew: CrewMember[],
  shifts: ShiftRecord[],
  periodStartKey: string,
): CrewPeriodSummary[] {
  const periodShifts = shifts.filter((s) => s.payPeriodStart === periodStartKey);
  const activeMemberIds = new Set(
    shifts.filter((s) => s.status === 'active').map((s) => s.memberId),
  );

  // Include active crew plus archived crew who have shifts in this period
  const memberIdsWithShifts = new Set(periodShifts.map((s) => s.memberId));
  const includedCrew = crew.filter(
    (member) => member.active || memberIdsWithShifts.has(member.id),
  );

  return includedCrew
    .map((member) => {
      const memberShifts = periodShifts.filter(
        (s) => s.memberId === member.id && s.status === 'completed',
      );
      let week1Minutes = 0;
      let week2Minutes = 0;
      let morningMinutes = 0;
      let nightMinutes = 0;

      for (const shift of memberShifts) {
        const week = getWeekIndexForShift(shift.clockInMs, periodStartKey);
        if (week === 1) {
          week1Minutes += shift.durationMinutes;
        } else {
          week2Minutes += shift.durationMinutes;
        }
        if (shift.shiftType === 'morning') {
          morningMinutes += shift.durationMinutes;
        } else {
          nightMinutes += shift.durationMinutes;
        }
      }

      const totalMinutes = week1Minutes + week2Minutes;
      const estimatedPay =
        member.hourlyRate > 0 ? (totalMinutes / 60) * member.hourlyRate : null;

      return {
        member,
        shiftCount: memberShifts.length,
        week1Minutes,
        week2Minutes,
        morningMinutes,
        nightMinutes,
        totalMinutes,
        estimatedPay,
        hasActiveShift: activeMemberIds.has(member.id),
      };
    })
    .sort((a, b) => a.member.name.localeCompare(b.member.name));
}

/**
 * Sum completed shift minutes across an array of shifts.
 */
export function sumShiftMinutes(shifts: ShiftRecord[]): {
  totalMinutes: number;
  morningMinutes: number;
  nightMinutes: number;
  completedCount: number;
} {
  let morningMinutes = 0;
  let nightMinutes = 0;
  let completedCount = 0;

  for (const shift of shifts) {
    if (shift.status !== 'completed') continue;
    completedCount += 1;
    if (shift.shiftType === 'morning') {
      morningMinutes += shift.durationMinutes;
    } else {
      nightMinutes += shift.durationMinutes;
    }
  }

  return {
    totalMinutes: morningMinutes + nightMinutes,
    morningMinutes,
    nightMinutes,
    completedCount,
  };
}

/**
 * Escape a single CSV cell safely per RFC 4180 (also guarding against formula injection).
 */
export function escapeCsvCell(value: string | number): string {
  const raw = String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/**
 * Build a downloadable CSV string for all shifts in a biweekly pay period.
 */
export function buildTimesheetCsv(
  shifts: ShiftRecord[],
  period: PayPeriodInfo,
): string {
  const header = [
    'Pay Period',
    'Week',
    'Date',
    'Crew Member',
    'Shift',
    'Clock In',
    'Clock Out',
    'Hours',
    'Status',
    'Notes',
  ];

  const sorted = [...shifts]
    .filter((s) => s.payPeriodStart === period.startKey)
    .sort((a, b) => a.clockInMs - b.clockInMs);

  const rows = sorted.map((shift) => {
    const week = `Week ${getWeekIndexForShift(shift.clockInMs, period.startKey)}`;
    const dateStr = toDateKey(new Date(shift.clockInMs));
    const inStr = formatTimeShort(shift.clockInMs);
    const outStr = shift.status === 'completed' ? formatTimeShort(shift.clockOutMs) : 'Active';
    const hours = shift.status === 'completed' ? formatHoursDecimal(shift.durationMinutes) : '—';
    const shiftLabel = shift.shiftType === 'morning' ? 'Morning' : 'Night';
    const statusLabel = shift.status === 'completed' ? 'Completed' : 'Clocked In';

    return [
      period.label,
      week,
      dateStr,
      shift.memberName,
      shiftLabel,
      inStr,
      outStr,
      hours,
      statusLabel,
      shift.notes,
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  return [header.map(escapeCsvCell).join(','), ...rows].join('\n');
}

/**
 * Build a clean plain-text payroll turn-in summary ready for text/email on Thursday.
 */
export function buildPayrollSummaryText(
  truckName: string,
  period: PayPeriodInfo,
  summaries: CrewPeriodSummary[],
): string {
  const lines: string[] = [
    `${truckName} — Biweekly Hours (${period.label})`,
    `Turn in: ${period.turnInLabel} | Week 1: ${period.week1Label} | Week 2: ${period.week2Label}`,
    '',
  ];

  let grandTotalMinutes = 0;
  for (const s of summaries) {
    grandTotalMinutes += s.totalMinutes;
    const paySuffix =
      s.estimatedPay !== null ? ` (${formatCurrency(s.estimatedPay)})` : '';
    lines.push(
      `${s.member.name}: ${formatHoursDecimal(s.totalMinutes)} hrs (W1: ${formatHoursDecimal(
        s.week1Minutes,
      )}, W2: ${formatHoursDecimal(s.week2Minutes)} · AM: ${formatHoursDecimal(
        s.morningMinutes,
      )}, PM: ${formatHoursDecimal(s.nightMinutes)})${paySuffix}`,
    );
  }

  lines.push('');
  lines.push(`Total Crew Hours: ${formatHoursDecimal(grandTotalMinutes)} hrs`);
  return lines.join('\n');
}

/**
 * Extract 1–2 uppercase initials for a crew member's monogram circle.
 */
export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/**
 * Validate crew member registration / edit input (requires name, phone, and email).
 */
export function validateCrewInput(input: {
  name: string;
  phone: string;
  email: string;
  role: string;
  hourlyRateRaw: string;
}):
  | {
      valid: true;
      name: string;
      phone: string;
      email: string;
      role: string;
      hourlyRate: number;
    }
  | { valid: false; error: string } {
  const name = input.name.trim();
  const phone = input.phone.trim();
  const email = input.email.trim();
  const role = input.role.trim();
  const rateStr = input.hourlyRateRaw.trim();

  if (!name) {
    return { valid: false, error: 'Please enter a name.' };
  }
  if (name.length > VALIDATION_LIMITS.memberNameMaxLength) {
    return {
      valid: false,
      error: `Name must be ${VALIDATION_LIMITS.memberNameMaxLength} characters or fewer.`,
    };
  }

  const digitsOnly = phone.replace(/\D/g, '');
  if (!phone || digitsOnly.length < 7) {
    return { valid: false, error: 'Please enter a valid phone number.' };
  }
  if (phone.length > VALIDATION_LIMITS.memberPhoneMaxLength) {
    return {
      valid: false,
      error: `Phone number must be ${VALIDATION_LIMITS.memberPhoneMaxLength} characters or fewer.`,
    };
  }

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { valid: false, error: 'Please enter a valid email address.' };
  }
  if (email.length > VALIDATION_LIMITS.memberEmailMaxLength) {
    return {
      valid: false,
      error: `Email must be ${VALIDATION_LIMITS.memberEmailMaxLength} characters or fewer.`,
    };
  }

  if (role.length > VALIDATION_LIMITS.memberRoleMaxLength) {
    return {
      valid: false,
      error: `Role must be ${VALIDATION_LIMITS.memberRoleMaxLength} characters or fewer.`,
    };
  }

  let hourlyRate = 0;
  if (rateStr !== '') {
    const parsed = Number(rateStr);
    if (Number.isNaN(parsed) || parsed < 0 || parsed > VALIDATION_LIMITS.maxHourlyRate) {
      return {
        valid: false,
        error: `Hourly rate must be between 0 and ${VALIDATION_LIMITS.maxHourlyRate}.`,
      };
    }
    hourlyRate = Math.round(parsed * 100) / 100;
  }

  return { valid: true, name, phone, email, role, hourlyRate };
}

export interface PeriodDayColumn {
  dateKey: string; // YYYY-MM-DD
  weekdayShort: string; // 'Thu'
  monthDayNumeric: string; // '12/17'
  weekIndex: 1 | 2;
}

export interface DailyCellSummary {
  totalMinutes: number;
  morningMinutes: number;
  nightMinutes: number;
  shiftCount: number;
  hasActiveShift: boolean;
}

export interface CrewMatrixRow {
  member: CrewMember;
  byDate: Record<string, DailyCellSummary>;
  totalMinutes: number;
  morningMinutes: number;
  nightMinutes: number;
  estimatedPay: number | null;
}

export interface DailyMatrixResult {
  days: PeriodDayColumn[];
  rows: CrewMatrixRow[];
  columnTotals: Record<string, number>;
  grandTotalMinutes: number;
  grandMorningMinutes: number;
  grandNightMinutes: number;
  grandTotalPay: number;
  hasAnyRate: boolean;
}

/**
 * Generate the day columns for Week 1 (days 0–6), Week 2 (days 7–13), or Full 2 Weeks (0–13).
 */
export function getPeriodDayColumns(
  periodStartKey: string,
  range: 'week1' | 'week2' | 'both',
): PeriodDayColumn[] {
  const startOffset = range === 'week2' ? 7 : 0;
  const count = range === 'both' ? 14 : 7;
  const days: PeriodDayColumn[] = [];

  for (let i = 0; i < count; i++) {
    const offset = startOffset + i;
    const dateKey = addDays(periodStartKey, offset);
    const d = parseDateKey(dateKey);
    const weekdayShort = d.toLocaleDateString('en-US', { weekday: 'short' });
    const monthDayNumeric = `${d.getMonth() + 1}/${d.getDate()}`;
    days.push({
      dateKey,
      weekdayShort,
      monthDayNumeric,
      weekIndex: offset < 7 ? 1 : 2,
    });
  }
  return days;
}

/**
 * Build an Excel-style daily hours matrix across Week 1, Week 2, or the full 2-week pay period,
 * optionally filtered to a single crew member.
 */
export function buildDailyHoursMatrix(
  crew: CrewMember[],
  shifts: ShiftRecord[],
  periodStartKey: string,
  range: 'week1' | 'week2' | 'both',
  memberFilterId: string = 'all',
): DailyMatrixResult {
  const days = getPeriodDayColumns(periodStartKey, range);
  const dayKeySet = new Set(days.map((d) => d.dateKey));
  const columnTotals: Record<string, number> = {};
  for (const d of days) columnTotals[d.dateKey] = 0;

  const periodShifts = shifts.filter((s) => s.payPeriodStart === periodStartKey);
  const memberIdsWithShifts = new Set(periodShifts.map((s) => s.memberId));
  const eligibleCrew = crew
    .filter((m) => {
      if (memberFilterId !== 'all') return m.id === memberFilterId;
      return m.active || memberIdsWithShifts.has(m.id);
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  let grandTotalMinutes = 0;
  let grandMorningMinutes = 0;
  let grandNightMinutes = 0;
  let grandTotalPay = 0;
  let hasAnyRate = false;

  const rows: CrewMatrixRow[] = eligibleCrew.map((member) => {
    const byDate: Record<string, DailyCellSummary> = {};
    for (const d of days) {
      byDate[d.dateKey] = {
        totalMinutes: 0,
        morningMinutes: 0,
        nightMinutes: 0,
        shiftCount: 0,
        hasActiveShift: false,
      };
    }

    let totalMinutes = 0;
    let morningMinutes = 0;
    let nightMinutes = 0;

    for (const shift of periodShifts) {
      if (shift.memberId !== member.id) continue;
      const dateKey = toDateKey(new Date(shift.clockInMs));
      if (!dayKeySet.has(dateKey)) continue;

      const cell = byDate[dateKey];
      if (shift.status === 'active') {
        cell.hasActiveShift = true;
        continue;
      }

      cell.totalMinutes += shift.durationMinutes;
      cell.shiftCount += 1;
      if (shift.shiftType === 'morning') {
        cell.morningMinutes += shift.durationMinutes;
        morningMinutes += shift.durationMinutes;
      } else {
        cell.nightMinutes += shift.durationMinutes;
        nightMinutes += shift.durationMinutes;
      }
      totalMinutes += shift.durationMinutes;
      columnTotals[dateKey] += shift.durationMinutes;
    }

    const estimatedPay =
      member.hourlyRate > 0 ? (totalMinutes / 60) * member.hourlyRate : null;

    grandTotalMinutes += totalMinutes;
    grandMorningMinutes += morningMinutes;
    grandNightMinutes += nightMinutes;
    if (estimatedPay !== null) {
      grandTotalPay += estimatedPay;
      hasAnyRate = true;
    }

    return {
      member,
      byDate,
      totalMinutes,
      morningMinutes,
      nightMinutes,
      estimatedPay,
    };
  });

  return {
    days,
    rows,
    columnTotals,
    grandTotalMinutes,
    grandMorningMinutes,
    grandNightMinutes,
    grandTotalPay,
    hasAnyRate,
  };
}

/**
 * Export the Excel-style daily hours matrix as a clean RFC-4180 CSV spreadsheet.
 */
export function buildDailyMatrixCsv(matrix: DailyMatrixResult): string {
  const header = [
    'Crew Member',
    'Phone',
    'Email',
    ...matrix.days.map((d) => `${d.weekdayShort} ${d.monthDayNumeric}`),
    'Morning Hrs',
    'Night Hrs',
    'Total Hrs',
    'Est. Pay',
  ];

  const dataRows = matrix.rows.map((row) => [
    row.member.name,
    row.member.phone,
    row.member.email,
    ...matrix.days.map((d) => {
      const mins = row.byDate[d.dateKey]?.totalMinutes ?? 0;
      return mins > 0 ? formatHoursDecimal(mins) : '';
    }),
    formatHoursDecimal(row.morningMinutes),
    formatHoursDecimal(row.nightMinutes),
    formatHoursDecimal(row.totalMinutes),
    row.estimatedPay !== null ? row.estimatedPay.toFixed(2) : '',
  ]);

  const totalRow = [
    'TOTAL',
    '',
    '',
    ...matrix.days.map((d) => {
      const mins = matrix.columnTotals[d.dateKey] ?? 0;
      return mins > 0 ? formatHoursDecimal(mins) : '0.00';
    }),
    formatHoursDecimal(matrix.grandMorningMinutes),
    formatHoursDecimal(matrix.grandNightMinutes),
    formatHoursDecimal(matrix.grandTotalMinutes),
    matrix.hasAnyRate ? matrix.grandTotalPay.toFixed(2) : '',
  ];

  return [header, ...dataRows, totalRow]
    .map((line) => line.map(escapeCsvCell).join(','))
    .join('\n');
}

/**
 * Validate manual shift creation or correction input.
 */
export function validateShiftInput(input: {
  memberId: string;
  clockInValue: string;
  clockOutValue: string;
  notes: string;
  anchorDateKey: string;
}):
  | {
      valid: true;
      clockInMs: number;
      clockOutMs: number;
      durationMinutes: number;
      payPeriodStart: string;
      notes: string;
    }
  | { valid: false; error: string } {
  if (!input.memberId.trim()) {
    return { valid: false, error: 'Please select a crew member.' };
  }

  const clockInMs = fromDateTimeLocalValue(input.clockInValue);
  if (clockInMs === null) {
    return { valid: false, error: 'Please enter a valid clock-in date and time.' };
  }

  const clockOutMs = fromDateTimeLocalValue(input.clockOutValue);
  if (clockOutMs === null) {
    return { valid: false, error: 'Please enter a valid clock-out date and time.' };
  }

  if (clockOutMs < clockInMs) {
    return { valid: false, error: 'Clock-out time cannot be earlier than clock-in time.' };
  }

  if (clockOutMs - clockInMs > VALIDATION_LIMITS.maxShiftMs) {
    return { valid: false, error: 'A single shift cannot exceed 24 hours.' };
  }

  const notes = input.notes.trim();
  if (notes.length > VALIDATION_LIMITS.shiftNotesMaxLength) {
    return {
      valid: false,
      error: `Notes must be ${VALIDATION_LIMITS.shiftNotesMaxLength} characters or fewer.`,
    };
  }

  const shiftDateKey = toDateKey(new Date(clockInMs));
  const payPeriodStart = getPayPeriodStartKey(input.anchorDateKey, shiftDateKey);
  const durationMinutes = computeDurationMinutes(clockInMs, clockOutMs);

  return {
    valid: true,
    clockInMs,
    clockOutMs,
    durationMinutes,
    payPeriodStart,
    notes,
  };
}

/**
 * Validate quick manual entry where the user enters a date, shift type (morning/night),
 * and total hours worked (e.g. 6.5) instead of picking exact start/end timestamps.
 */
export function validateManualHoursInput(input: {
  memberId: string;
  dateKey: string;
  shiftType: ShiftType;
  hoursRaw: string;
  notes: string;
  anchorDateKey: string;
}):
  | {
      valid: true;
      clockInMs: number;
      clockOutMs: number;
      durationMinutes: number;
      payPeriodStart: string;
      notes: string;
    }
  | { valid: false; error: string } {
  if (!input.memberId.trim()) {
    return { valid: false, error: 'Please select a crew member.' };
  }
  if (!VALIDATION_LIMITS.datePattern.test(input.dateKey)) {
    return { valid: false, error: 'Please select a valid date.' };
  }
  const hours = Number(input.hoursRaw.trim());
  if (!input.hoursRaw.trim() || Number.isNaN(hours) || hours <= 0) {
    return { valid: false, error: 'Enter hours greater than 0.' };
  }
  if (hours > 24) {
    return { valid: false, error: 'A single shift cannot exceed 24 hours.' };
  }

  const notes = input.notes.trim();
  if (notes.length > VALIDATION_LIMITS.shiftNotesMaxLength) {
    return {
      valid: false,
      error: `Notes must be ${VALIDATION_LIMITS.shiftNotesMaxLength} characters or fewer.`,
    };
  }

  const [y, m, d] = input.dateKey.split('-').map(Number);
  const startHour = input.shiftType === 'morning' ? 6 : 16;
  const startMinute = input.shiftType === 'morning' ? 30 : 0;
  const durationMinutes = Math.min(
    VALIDATION_LIMITS.maxShiftMinutes,
    Math.max(1, Math.round(hours * 60)),
  );
  const clockInMs = new Date(y, (m ?? 1) - 1, d ?? 1, startHour, startMinute, 0, 0).getTime();
  const clockOutMs = clockInMs + durationMinutes * 60_000;
  const payPeriodStart = getPayPeriodStartKey(input.anchorDateKey, input.dateKey);

  return {
    valid: true,
    clockInMs,
    clockOutMs,
    durationMinutes,
    payPeriodStart,
    notes,
  };
}

export const COLOR_STYLES: Record<ColorKey, { bg: string; text: string }> = {
  amber: { bg: 'bg-[#FEF3E6]', text: 'text-[#B54708]' },
  slate: { bg: 'bg-[#E9EEF5]', text: 'text-[#344054]' },
  teal: { bg: 'bg-[#E6F4F1]', text: 'text-[#115E59]' },
  rose: { bg: 'bg-[#FCECEF]', text: 'text-[#9F1239]' },
  indigo: { bg: 'bg-[#ECEFFE]', text: 'text-[#3730A3]' },
  stone: { bg: 'bg-[#EFECE8]', text: 'text-[#44403C]' },
};
