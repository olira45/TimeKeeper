import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregateCrewPeriodSummary,
  buildDailyHoursMatrix,
  buildDailyMatrixCsv,
  buildPayPeriodInfo,
  buildPayrollSummaryText,
  buildTimesheetCsv,
  computeDurationMinutes,
  escapeCsvCell,
  formatCurrency,
  formatElapsedTimer,
  formatHoursDecimal,
  formatHoursHuman,
  getPayPeriodStartKey,
  getWeekIndexForShift,
  shiftPayPeriodStart,
  validateCrewInput,
  validateManualHoursInput,
  validateShiftInput,
} from './timeUtils';
import type { CrewMember, ShiftRecord } from '../types';

test('biweekly Thursday pay period anchors 12/17 through 12/30 and rolls over on 12/31', () => {
  const anchor = '2026-12-17';
  assert.equal(getPayPeriodStartKey(anchor, '2026-12-17'), '2026-12-17');
  assert.equal(getPayPeriodStartKey(anchor, '2026-12-22'), '2026-12-17');
  assert.equal(getPayPeriodStartKey(anchor, '2026-12-30'), '2026-12-17');
  assert.equal(getPayPeriodStartKey(anchor, '2026-12-31'), '2026-12-31');
  assert.equal(getPayPeriodStartKey(anchor, '2026-12-16'), '2026-12-03');
});

test('pay period info formats 12/17 – 12/31 and crosses year boundary cleanly', () => {
  const current = buildPayPeriodInfo('2026-12-17', '2026-12-22', '2026-12-17');
  assert.equal(current.endKey, '2026-12-31');
  assert.equal(current.lastWorkDayKey, '2026-12-30');
  assert.equal(current.label, 'Dec 17 – Dec 31, 2026');
  assert.equal(current.week1EndKey, '2026-12-23');
  assert.equal(current.week2StartKey, '2026-12-24');
  assert.equal(current.turnInLabel, 'Thu, Dec 31');
  assert.equal(current.isCurrent, true);

  const nextStart = shiftPayPeriodStart('2026-12-17', 1);
  assert.equal(nextStart, '2026-12-31');
  const next = buildPayPeriodInfo(nextStart, '2026-12-22', '2026-12-17');
  assert.equal(next.endKey, '2027-01-14');
  assert.equal(next.label, 'Dec 31, 2026 – Jan 14, 2027');
  assert.equal(next.isCurrent, false);
});

test('week assignment places Dec 17-23 in Week 1 and Dec 24-30 in Week 2', () => {
  const w1Start = new Date(2026, 11, 17, 7, 0).getTime();
  const w1End = new Date(2026, 11, 23, 21, 0).getTime();
  const w2Start = new Date(2026, 11, 24, 8, 0).getTime();
  const w2End = new Date(2026, 11, 30, 22, 0).getTime();

  assert.equal(getWeekIndexForShift(w1Start, '2026-12-17'), 1);
  assert.equal(getWeekIndexForShift(w1End, '2026-12-17'), 1);
  assert.equal(getWeekIndexForShift(w2Start, '2026-12-17'), 2);
  assert.equal(getWeekIndexForShift(w2End, '2026-12-17'), 2);
});

test('computeDurationMinutes handles daytime and overnight night shifts', () => {
  const inMorning = new Date(2026, 11, 22, 6, 30).getTime();
  const outMorning = new Date(2026, 11, 22, 13, 0).getTime();
  assert.equal(computeDurationMinutes(inMorning, outMorning), 390);

  // Overnight night shift: 5:00 PM to 1:30 AM next morning = 8.5 hours
  const inNight = new Date(2026, 11, 22, 17, 0).getTime();
  const outNight = new Date(2026, 11, 23, 1, 30).getTime();
  assert.equal(computeDurationMinutes(inNight, outNight), 510);

  // Inverted timestamps clamp to 0
  assert.equal(computeDurationMinutes(outMorning, inMorning), 0);
});

test('formatting helpers return tabular timer, decimal hours, currency, and human labels', () => {
  assert.equal(formatElapsedTimer(3_723_000), '01:02:03');
  assert.equal(formatElapsedTimer(0), '00:00:00');
  assert.equal(formatHoursDecimal(390), '6.50');
  assert.equal(formatHoursHuman(390), '6h 30m');
  assert.equal(formatHoursHuman(180), '3h');
  assert.equal(formatHoursHuman(45), '45m');
  assert.equal(formatCurrency(1208.75), '$1,208.75');
});

test('aggregateCrewPeriodSummary totals Week 1, Week 2, morning, night, and pay', () => {
  const crew: CrewMember[] = [
    {
      id: 'm1',
      ownerUid: 'local',
      name: 'Maya',
      phone: '555-201-4400',
      email: 'maya@example.com',
      role: 'Grill',
      defaultShift: 'morning',
      colorKey: 'amber',
      hourlyRate: 20,
      active: true,
    },
    {
      id: 'm2',
      ownerUid: 'local',
      name: 'Carlos',
      phone: '555-201-4401',
      email: 'carlos@example.com',
      role: 'Window',
      defaultShift: 'night',
      colorKey: 'indigo',
      hourlyRate: 0,
      active: true,
    },
  ];

  const shifts: ShiftRecord[] = [
    {
      id: 's1',
      ownerUid: 'local',
      memberId: 'm1',
      memberName: 'Maya',
      shiftType: 'morning',
      clockInMs: new Date(2026, 11, 18, 6, 0).getTime(),
      clockOutMs: new Date(2026, 11, 18, 12, 30).getTime(),
      durationMinutes: 390,
      payPeriodStart: '2026-12-17',
      notes: 'Prep',
      status: 'completed',
    },
    {
      id: 's2',
      ownerUid: 'local',
      memberId: 'm1',
      memberName: 'Maya',
      shiftType: 'night',
      clockInMs: new Date(2026, 11, 26, 16, 0).getTime(),
      clockOutMs: new Date(2026, 11, 26, 22, 0).getTime(),
      durationMinutes: 360,
      payPeriodStart: '2026-12-17',
      notes: '',
      status: 'completed',
    },
    {
      id: 's3',
      ownerUid: 'local',
      memberId: 'm2',
      memberName: 'Carlos',
      shiftType: 'night',
      clockInMs: new Date(2026, 11, 22, 16, 0).getTime(),
      clockOutMs: 0,
      durationMinutes: 0,
      payPeriodStart: '2026-12-17',
      notes: '',
      status: 'active',
    },
  ];

  const summary = aggregateCrewPeriodSummary(crew, shifts, '2026-12-17');
  const maya = summary.find((r) => r.member.id === 'm1')!;
  const carlos = summary.find((r) => r.member.id === 'm2')!;

  assert.equal(maya.week1Minutes, 390);
  assert.equal(maya.week2Minutes, 360);
  assert.equal(maya.morningMinutes, 390);
  assert.equal(maya.nightMinutes, 360);
  assert.equal(maya.totalMinutes, 750);
  assert.equal(maya.estimatedPay, 250);
  assert.equal(maya.hasActiveShift, false);

  assert.equal(carlos.totalMinutes, 0);
  assert.equal(carlos.estimatedPay, null);
  assert.equal(carlos.hasActiveShift, true);

  const period = buildPayPeriodInfo('2026-12-17', '2026-12-22', '2026-12-17');
  const text = buildPayrollSummaryText('Main Truck', period, summary);
  assert.match(text, /Maya: 12\.50 hrs/);
  assert.match(text, /\$250\.00/);
});

test('CSV escaping guards quotes and formula prefixes', () => {
  assert.equal(escapeCsvCell('Morning, Rush'), '"Morning, Rush"');
  assert.equal(escapeCsvCell('=SUM(A1)'), "'=SUM(A1)");
  const period = buildPayPeriodInfo('2026-12-17', '2026-12-22', '2026-12-17');
  const csv = buildTimesheetCsv(
    [
      {
        id: 's1',
        ownerUid: 'local',
        memberId: 'm1',
        memberName: 'Maya',
        shiftType: 'morning',
        clockInMs: new Date(2026, 11, 18, 6, 0).getTime(),
        clockOutMs: new Date(2026, 11, 18, 12, 0).getTime(),
        durationMinutes: 360,
        payPeriodStart: '2026-12-17',
        notes: 'Said "hello"',
        status: 'completed',
      },
    ],
    period,
  );
  assert.match(csv, /Pay Period,Week,Date,Crew Member/);
  assert.match(csv, /"Said ""hello"""/);
});

test('buildDailyHoursMatrix builds whole-crew and single-person Excel grids and CSV', () => {
  const crew: CrewMember[] = [
    {
      id: 'm1',
      ownerUid: 'local',
      name: 'Jordan',
      phone: '555-111-2222',
      email: 'jordan@example.com',
      role: 'Grill',
      defaultShift: 'morning',
      colorKey: 'amber',
      hourlyRate: 20,
      active: true,
    },
    {
      id: 'm2',
      ownerUid: 'local',
      name: 'Sam',
      phone: '555-333-4444',
      email: 'sam@example.com',
      role: 'Window',
      defaultShift: 'night',
      colorKey: 'teal',
      hourlyRate: 18,
      active: true,
    },
  ];
  const shifts: ShiftRecord[] = [
    {
      id: 's1',
      ownerUid: 'local',
      memberId: 'm1',
      memberName: 'Jordan',
      shiftType: 'morning',
      clockInMs: new Date(2026, 11, 17, 6, 0).getTime(),
      clockOutMs: new Date(2026, 11, 17, 12, 0).getTime(),
      durationMinutes: 360,
      payPeriodStart: '2026-12-17',
      notes: '',
      status: 'completed',
    },
    {
      id: 's2',
      ownerUid: 'local',
      memberId: 'm2',
      memberName: 'Sam',
      shiftType: 'night',
      clockInMs: new Date(2026, 11, 17, 16, 0).getTime(),
      clockOutMs: new Date(2026, 11, 17, 21, 0).getTime(),
      durationMinutes: 300,
      payPeriodStart: '2026-12-17',
      notes: '',
      status: 'completed',
    },
  ];

  const wholeWeek1 = buildDailyHoursMatrix(crew, shifts, '2026-12-17', 'week1', 'all');
  assert.equal(wholeWeek1.days.length, 7);
  assert.equal(wholeWeek1.rows.length, 2);
  assert.equal(wholeWeek1.columnTotals['2026-12-17'], 660);
  assert.equal(wholeWeek1.grandTotalMinutes, 660);

  const singlePerson = buildDailyHoursMatrix(crew, shifts, '2026-12-17', 'both', 'm1');
  assert.equal(singlePerson.days.length, 14);
  assert.equal(singlePerson.rows.length, 1);
  assert.equal(singlePerson.grandTotalMinutes, 360);

  const csv = buildDailyMatrixCsv(wholeWeek1);
  assert.match(csv, /Crew Member,Phone,Email,Thu 12\/17/);
  assert.match(csv, /Jordan,555-111-2222,jordan@example\.com,6\.00/);
  assert.match(csv, /TOTAL,,,11\.00/);
});

test('validation requires name, valid phone, valid email, valid rates, and valid shift times', () => {
  assert.equal(
    validateCrewInput({ name: '   ', phone: '555-123-4567', email: 'a@b.com', role: 'Grill', hourlyRateRaw: '' }).valid,
    false,
  );
  assert.equal(
    validateCrewInput({ name: 'Alex', phone: '123', email: 'a@b.com', role: 'Grill', hourlyRateRaw: '' }).valid,
    false,
  );
  assert.equal(
    validateCrewInput({ name: 'Alex', phone: '555-123-4567', email: 'not-an-email', role: 'Grill', hourlyRateRaw: '' }).valid,
    false,
  );
  assert.equal(
    validateCrewInput({ name: 'Alex', phone: '555-123-4567', email: 'alex@example.com', role: 'Grill', hourlyRateRaw: '-5' }).valid,
    false,
  );
  assert.equal(
    validateCrewInput({ name: 'Alex', phone: '555-123-4567', email: 'alex@example.com', role: 'Grill', hourlyRateRaw: '18.50' }).valid,
    true,
  );

  assert.equal(
    validateShiftInput({
      memberId: 'm1',
      clockInValue: '2026-12-22T15:00',
      clockOutValue: '2026-12-22T14:00',
      notes: '',
      anchorDateKey: '2026-12-17',
    }).valid,
    false,
  );

  assert.equal(
    validateShiftInput({
      memberId: 'm1',
      clockInValue: '2026-12-21T06:00',
      clockOutValue: '2026-12-22T08:00',
      notes: '',
      anchorDateKey: '2026-12-17',
    }).valid,
    false,
  );

  const validShift = validateShiftInput({
    memberId: 'm1',
    clockInValue: '2026-12-22T06:00',
    clockOutValue: '2026-12-22T12:30',
    notes: 'Breakfast rush',
    anchorDateKey: '2026-12-17',
  });
  assert.equal(validShift.valid, true);
  if (validShift.valid) {
    assert.equal(validShift.durationMinutes, 390);
    assert.equal(validShift.payPeriodStart, '2026-12-17');
  }
});

test('validateManualHoursInput computes timestamps, fractional durations, and past periods', () => {
  assert.equal(
    validateManualHoursInput({
      memberId: 'm1',
      dateKey: '2026-12-15',
      shiftType: 'morning',
      hoursRaw: '0',
      notes: '',
      anchorDateKey: '2026-12-17',
    }).valid,
    false,
  );
  assert.equal(
    validateManualHoursInput({
      memberId: 'm1',
      dateKey: '2026-12-15',
      shiftType: 'night',
      hoursRaw: '25',
      notes: '',
      anchorDateKey: '2026-12-17',
    }).valid,
    false,
  );

  // Last week (Dec 15) belongs to the prior period starting Dec 3, 2026
  const lastWeek = validateManualHoursInput({
    memberId: 'm1',
    dateKey: '2026-12-15',
    shiftType: 'night',
    hoursRaw: '6.5',
    notes: 'Forgot to clock in',
    anchorDateKey: '2026-12-17',
  });
  assert.equal(lastWeek.valid, true);
  if (lastWeek.valid) {
    assert.equal(lastWeek.durationMinutes, 390);
    assert.equal(lastWeek.payPeriodStart, '2026-12-03');
    assert.equal(new Date(lastWeek.clockInMs).getHours(), 16);
    assert.equal(lastWeek.clockOutMs - lastWeek.clockInMs, 390 * 60_000);
  }
});
