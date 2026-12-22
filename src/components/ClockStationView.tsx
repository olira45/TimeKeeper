import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CalendarPlus,
  Check,
  ChevronDown,
  History,
  Moon,
  Pencil,
  Sun,
  UserPlus,
} from 'lucide-react';
import type { CrewMember, PayPeriodInfo, ShiftRecord, ShiftType } from '../types';
import {
  COLOR_STYLES,
  formatDateShort,
  formatElapsedTimer,
  formatHoursDecimal,
  formatHoursHuman,
  formatTimeShort,
  getInitials,
  suggestShiftType,
  validateCrewInput,
} from '../utils/timeUtils';
import { PeriodSwitcher } from './PeriodSwitcher';

type FlowStep =
  | 'roster'
  | 'action'
  | 'history'
  | 'new-name'
  | 'new-contact'
  | 'new-shift'
  | 'done';

interface ClockStationViewProps {
  truckName: string;
  crew: CrewMember[];
  shifts: ShiftRecord[];
  period: PayPeriodInfo;
  nowMs: number;
  onRegisterAndClockIn: (input: {
    name: string;
    phone: string;
    email: string;
    role: string;
    shiftType: ShiftType;
    notes: string;
  }) => CrewMember;
  onClockIn: (member: CrewMember, shiftType: ShiftType, notes: string) => void;
  onClockOut: (shift: ShiftRecord, notes: string) => void;
  onUpdateActiveShiftType: (shift: ShiftRecord, shiftType: ShiftType) => void;
  onAddHours: (memberId: string) => void;
  onEditShift: (shift: ShiftRecord) => void;
  onPrevPeriod: () => void;
  onNextPeriod: () => void;
  onJumpCurrentPeriod: () => void;
}

export function ClockStationView({
  truckName,
  crew,
  shifts,
  period,
  nowMs,
  onRegisterAndClockIn,
  onClockIn,
  onClockOut,
  onUpdateActiveShiftType,
  onAddHours,
  onEditShift,
  onPrevPeriod,
  onNextPeriod,
  onJumpCurrentPeriod,
}: ClockStationViewProps) {
  const activeCrew = useMemo(
    () => crew.filter((c) => c.active).sort((a, b) => a.name.localeCompare(b.name)),
    [crew],
  );

  const activeShiftByMember = useMemo(() => {
    const map = new Map<string, ShiftRecord>();
    for (const s of shifts) {
      if (s.status === 'active') map.set(s.memberId, s);
    }
    return map;
  }, [shifts]);

  const periodMinutesByMember = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of shifts) {
      if (s.status === 'completed' && s.payPeriodStart === period.startKey) {
        map.set(s.memberId, (map.get(s.memberId) ?? 0) + s.durationMinutes);
      }
    }
    return map;
  }, [shifts, period.startKey]);

  const [step, setStep] = useState<FlowStep>('roster');
  const [direction, setDirection] = useState<'forward' | 'back'>('forward');
  const [activeMemberId, setActiveMemberId] = useState<string | null>(null);

  const [shiftType, setShiftType] = useState<ShiftType>(() => suggestShiftType(new Date(nowMs)));
  const [notes, setNotes] = useState('');
  const [showNoteInput, setShowNoteInput] = useState(false);

  // Guided new person registration state
  const [regName, setRegName] = useState('');
  const [regRole, setRegRole] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regError, setRegError] = useState('');

  const [doneInfo, setDoneInfo] = useState<{
    memberName: string;
    action: 'in' | 'out';
    headline: string;
    detail: string;
  } | null>(null);

  const doneTimerRef = useRef<number | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const phoneInputRef = useRef<HTMLInputElement | null>(null);

  const selectedMember = useMemo(
    () => activeCrew.find((c) => c.id === activeMemberId) ?? null,
    [activeCrew, activeMemberId],
  );
  const activeShift = selectedMember ? activeShiftByMember.get(selectedMember.id) ?? null : null;

  const goToStep = (next: FlowStep, dir: 'forward' | 'back') => {
    setDirection(dir);
    setRegError('');
    setStep(next);
  };

  // Focus primary input immediately when entering a text step
  useEffect(() => {
    if (step === 'new-name') {
      window.setTimeout(() => nameInputRef.current?.focus(), 140);
    } else if (step === 'new-contact') {
      window.setTimeout(() => phoneInputRef.current?.focus(), 140);
    }
  }, [step]);

  // Smooth auto-return after confirmation stamp so tablet is ready for next person
  useEffect(() => {
    if (step !== 'done') {
      if (doneTimerRef.current !== null) {
        window.clearTimeout(doneTimerRef.current);
        doneTimerRef.current = null;
      }
      return;
    }
    doneTimerRef.current = window.setTimeout(() => {
      setActiveMemberId(null);
      setDoneInfo(null);
      goToStep('roster', 'back');
    }, 3800);
    return () => {
      if (doneTimerRef.current !== null) {
        window.clearTimeout(doneTimerRef.current);
        doneTimerRef.current = null;
      }
    };
  }, [step]);

  const handleOpenMember = (member: CrewMember) => {
    const existing = activeShiftByMember.get(member.id) ?? null;
    setActiveMemberId(member.id);
    if (existing) {
      setShiftType(existing.shiftType);
      setNotes(existing.notes);
      setShowNoteInput(Boolean(existing.notes));
    } else {
      const hint = suggestShiftType(new Date(nowMs));
      setShiftType(hint === 'night' ? 'night' : member.defaultShift);
      setNotes('');
      setShowNoteInput(false);
    }
    goToStep('action', 'forward');
  };

  const handleStartNewPerson = () => {
    setRegName('');
    setRegRole('');
    setRegPhone('');
    setRegEmail('');
    setNotes('');
    setShowNoteInput(false);
    setShiftType(suggestShiftType(new Date(nowMs)));
    setRegError('');
    goToStep('new-name', 'forward');
  };

  const handleNameNext = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = regName.trim();
    if (!trimmed) {
      setRegError('Enter your name to continue.');
      return;
    }
    goToStep('new-contact', 'forward');
  };

  const handleContactNext = (e: FormEvent) => {
    e.preventDefault();
    const validation = validateCrewInput({
      name: regName,
      phone: regPhone,
      email: regEmail,
      role: regRole,
      hourlyRateRaw: '',
    });
    if (!validation.valid) {
      setRegError(validation.error);
      return;
    }
    setRegPhone(validation.phone);
    setRegEmail(validation.email);
    goToStep('new-shift', 'forward');
  };

  const handleCompleteNewPerson = () => {
    const validation = validateCrewInput({
      name: regName,
      phone: regPhone,
      email: regEmail,
      role: regRole,
      hourlyRateRaw: '',
    });
    if (!validation.valid) {
      setRegError(validation.error);
      return;
    }
    const created = onRegisterAndClockIn({
      name: validation.name,
      phone: validation.phone,
      email: validation.email,
      role: validation.role,
      shiftType,
      notes: notes.trim(),
    });
    setDoneInfo({
      memberName: created.name,
      action: 'in',
      headline: "You're clocked in",
      detail: `${shiftType === 'morning' ? 'Morning shift' : 'Night shift'} · ${formatTimeShort(Date.now())}`,
    });
    goToStep('done', 'forward');
  };

  const handleClockIn = () => {
    if (!selectedMember) return;
    onClockIn(selectedMember, shiftType, notes.trim());
    setDoneInfo({
      memberName: selectedMember.name,
      action: 'in',
      headline: "You're clocked in",
      detail: `${shiftType === 'morning' ? 'Morning shift' : 'Night shift'} · ${formatTimeShort(Date.now())}`,
    });
    goToStep('done', 'forward');
  };

  const handleClockOut = () => {
    if (!selectedMember || !activeShift) return;
    const outNow = Date.now();
    const elapsedSec = Math.max(0, Math.round((outNow - activeShift.clockInMs) / 1000));
    const addedMins = Math.max(0, Math.round((outNow - activeShift.clockInMs) / 60_000));
    const prevMins = periodMinutesByMember.get(selectedMember.id) ?? 0;
    const durLabel =
      elapsedSec < 60
        ? `less than 1 min (${elapsedSec}s)`
        : formatHoursHuman(addedMins);
    onClockOut(activeShift, notes.trim());
    setDoneInfo({
      memberName: selectedMember.name,
      action: 'out',
      headline: "You're clocked out",
      detail: `${formatHoursDecimal(addedMins)} hrs (${durLabel}) · Period total: ${formatHoursDecimal(prevMins + addedMins)} hrs`,
    });
    goToStep('done', 'forward');
  };

  const handleToggleActiveShift = (nextType: ShiftType) => {
    setShiftType(nextType);
    if (activeShift && activeShift.shiftType !== nextType) {
      onUpdateActiveShiftType(activeShift, nextType);
    }
  };

  const handleReturnRoster = () => {
    setActiveMemberId(null);
    setDoneInfo(null);
    goToStep('roster', 'back');
  };

  const stepAnimClass =
    direction === 'forward' ? 'animate-step-forward' : 'animate-step-back';

  const nowTimeLabel = new Date(nowMs).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
  const nowDateLabel = new Date(nowMs).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });

  // ── Guided Step: Done Confirmation Stamp ──
  if (step === 'done' && doneInfo) {
    return (
      <div
        key="step-done"
        className="max-w-lg mx-auto py-8 sm:py-12 animate-view-enter"
      >
        <div className="bg-white border border-[#E4E7EC] rounded-3xl p-8 sm:p-10 text-center overflow-hidden relative">
          <div
            className={`w-16 h-16 mx-auto rounded-full flex items-center justify-center animate-stamp-pop ${
              doneInfo.action === 'in'
                ? 'bg-[#ECFDF3] text-[#15803D]'
                : 'bg-[#F2F4F7] text-[#101828]'
            }`}
          >
            <Check className="w-8 h-8" strokeWidth={2.5} aria-hidden="true" />
          </div>

          <h1 className="mt-5 font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#101828]">
            {doneInfo.headline}
          </h1>
          <p className="mt-2 font-display text-lg font-semibold text-[#344054]">
            {doneInfo.memberName}
          </p>
          <p className="mt-2 font-mono text-sm text-[#667085] tabular-nums">
            {doneInfo.detail}
          </p>

          <button
            type="button"
            onClick={handleReturnRoster}
            className="tap-scale mt-8 w-full min-h-[58px] px-6 rounded-2xl bg-[#101828] hover:bg-[#1D2939] text-white text-base font-semibold"
          >
            Done
          </button>

          {/* Subtle bottom drain bar showing auto-return for next crew member */}
          <div
            aria-hidden="true"
            className="absolute bottom-0 left-0 right-0 h-1 bg-[#F2F4F7]"
          >
            <div className="h-full w-full bg-[#D95D1E] animate-countdown-drain" />
          </div>
        </div>
      </div>
    );
  }

  // ── Guided Step: Action for Existing Crew Member ──
  if (step === 'action' && selectedMember) {
    const palette = COLOR_STYLES[selectedMember.colorKey] ?? COLOR_STYLES.slate;
    const periodMinutes = periodMinutesByMember.get(selectedMember.id) ?? 0;

    return (
      <div key={`action-${selectedMember.id}`} className={`max-w-lg mx-auto ${stepAnimClass}`}>
        <button
          type="button"
          onClick={handleReturnRoster}
          className="tap-scale-sm mb-3 min-h-[44px] px-3 -ml-3 inline-flex items-center gap-2 rounded-xl text-sm font-semibold text-[#475467] hover:text-[#101828] hover:bg-[#EAECEF]/60"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to crew
        </button>

        <section
          aria-labelledby="action-member-name"
          className="bg-white border border-[#E4E7EC] rounded-3xl p-5 sm:p-6"
        >
          <div className="flex flex-col items-center text-center">
            <div
              className={`w-13 h-13 mx-auto rounded-full flex items-center justify-center font-display text-base font-bold ${palette.bg} ${palette.text}`}
            >
              {getInitials(selectedMember.name)}
            </div>
            <h1
              id="action-member-name"
              className="mt-2.5 font-display text-2xl font-bold tracking-tight text-[#101828]"
            >
              {selectedMember.name}
            </h1>
            <p className="mt-0.5 text-sm text-[#667085]">
              {selectedMember.role || 'Crew'}
              <span aria-hidden="true" className="mx-1.5">·</span>
              <span className="font-mono tabular-nums text-[#344054]">
                {formatHoursDecimal(periodMinutes)} hrs
              </span>{' '}
              this period
            </p>
          </div>

          {activeShift ? (
            <div className="mt-5 space-y-4">
              <div className="py-4 px-4 rounded-2xl bg-[#F7F8FA] text-center">
                <p className="text-xs font-semibold text-[#15803D]">
                  Clocked in · {activeShift.shiftType === 'morning' ? 'Morning shift' : 'Night shift'}
                </p>
                <p
                  data-testid="live-shift-timer"
                  className="mt-1.5 font-mono text-4xl sm:text-5xl font-semibold tracking-tight text-[#101828] tabular-nums leading-none"
                >
                  {formatElapsedTimer(Math.max(0, nowMs - activeShift.clockInMs))}
                </p>
                <p className="mt-2 text-xs text-[#667085]">
                  Started{' '}
                  <span className="font-mono tabular-nums text-[#344054]">
                    {formatTimeShort(activeShift.clockInMs)}
                  </span>
                  <span aria-hidden="true" className="mx-1.5">·</span>
                  {formatDateShort(activeShift.clockInMs)}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    handleToggleActiveShift(
                      activeShift.shiftType === 'morning' ? 'night' : 'morning',
                    )
                  }
                  className="tap-scale-sm min-h-[38px] px-3.5 rounded-lg text-xs font-semibold text-[#475467] hover:text-[#101828] hover:bg-[#F2F4F7]"
                >
                  Switch to {activeShift.shiftType === 'morning' ? 'Night' : 'Morning'} shift
                </button>
                {!showNoteInput && (
                  <button
                    type="button"
                    onClick={() => setShowNoteInput(true)}
                    className="tap-scale-sm min-h-[38px] px-3 inline-flex items-center justify-center gap-1 rounded-lg text-xs font-medium text-[#667085] hover:text-[#101828] hover:bg-[#F2F4F7]"
                  >
                    <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                    Add note
                  </button>
                )}
              </div>

              {showNoteInput && (
                <div>
                  <label htmlFor="action-note" className="sr-only">
                    Shift note
                  </label>
                  <input
                    id="action-note"
                    type="text"
                    maxLength={200}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Add a note (optional)"
                    className="w-full min-h-[46px] px-4 rounded-2xl border border-[#D0D5DD] bg-white text-base text-[#101828] placeholder:text-[#98A2B3]"
                  />
                </div>
              )}

              <button
                type="button"
                onClick={handleClockOut}
                className="tap-scale w-full min-h-[58px] px-6 rounded-2xl bg-[#101828] hover:bg-[#1D2939] text-white text-lg font-bold"
              >
                Clock out
              </button>
            </div>
          ) : (
            <div className="mt-8 space-y-5">
              <div>
                <p className="text-xs font-medium text-[#667085] text-center mb-2.5">
                  Choose shift
                </p>
                <div
                  role="group"
                  aria-label="Choose shift type"
                  className="grid grid-cols-2 gap-3"
                >
                  <button
                    type="button"
                    aria-pressed={shiftType === 'morning'}
                    onClick={() => setShiftType('morning')}
                    className={`tap-scale min-h-[76px] p-4 rounded-2xl border flex flex-col items-center justify-center gap-1.5 text-sm font-semibold ${
                      shiftType === 'morning'
                        ? 'bg-[#FEF3E6] border-[#D95D1E] text-[#101828]'
                        : 'bg-[#F7F8FA] border-[#E4E7EC] text-[#475467] hover:bg-[#F2F4F7]'
                    }`}
                  >
                    <Sun
                      className={`w-5 h-5 ${
                        shiftType === 'morning' ? 'text-[#D95D1E]' : 'text-[#667085]'
                      }`}
                      aria-hidden="true"
                    />
                    Morning shift
                  </button>
                  <button
                    type="button"
                    aria-pressed={shiftType === 'night'}
                    onClick={() => setShiftType('night')}
                    className={`tap-scale min-h-[76px] p-4 rounded-2xl border flex flex-col items-center justify-center gap-1.5 text-sm font-semibold ${
                      shiftType === 'night'
                        ? 'bg-[#101828] border-[#101828] text-white'
                        : 'bg-[#F7F8FA] border-[#E4E7EC] text-[#475467] hover:bg-[#F2F4F7]'
                    }`}
                  >
                    <Moon
                      className={`w-5 h-5 ${
                        shiftType === 'night' ? 'text-white' : 'text-[#667085]'
                      }`}
                      aria-hidden="true"
                    />
                    Night shift
                  </button>
                </div>
              </div>

              {showNoteInput ? (
                <div>
                  <label htmlFor="clockin-note" className="sr-only">
                    Shift note
                  </label>
                  <input
                    id="clockin-note"
                    type="text"
                    maxLength={200}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder={
                      shiftType === 'morning' ? 'e.g. Prep & opening' : 'e.g. Evening event'
                    }
                    className="w-full min-h-[50px] px-4 rounded-2xl border border-[#D0D5DD] bg-white text-base text-[#101828] placeholder:text-[#98A2B3]"
                  />
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowNoteInput(true)}
                  className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 text-xs font-medium text-[#667085] hover:text-[#101828]"
                >
                  <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                  Add a shift note
                </button>
              )}

              <button
                type="button"
                onClick={handleClockIn}
                className="tap-scale w-full min-h-[64px] px-6 rounded-2xl bg-[#D95D1E] hover:bg-[#BE4E17] text-white text-lg font-bold"
              >
                Clock in
              </button>
            </div>
          )}

          {/* Secondary Manual Hours & History Actions */}
          <div className="mt-5 pt-5 border-t border-[#EAECF0] grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onAddHours(selectedMember.id)}
              className="tap-scale-sm min-h-[48px] px-3 rounded-xl bg-[#F7F8FA] hover:bg-[#EAECEF] border border-[#E4E7EC] inline-flex items-center justify-center gap-1.5 text-xs sm:text-sm font-semibold text-[#101828] whitespace-nowrap"
            >
              <CalendarPlus className="w-4 h-4 text-[#D95D1E]" aria-hidden="true" />
              Add past hours
            </button>
            <button
              type="button"
              onClick={() => goToStep('history', 'forward')}
              className="tap-scale-sm min-h-[48px] px-3 rounded-xl bg-[#F7F8FA] hover:bg-[#EAECEF] border border-[#E4E7EC] inline-flex items-center justify-center gap-1.5 text-xs sm:text-sm font-semibold text-[#344054] whitespace-nowrap"
            >
              <History className="w-4 h-4 text-[#475467]" aria-hidden="true" />
              My hours
            </button>
          </div>
        </section>
      </div>
    );
  }

  // ── Guided Step: Self-Service Hours & Edits History ──
  if (step === 'history' && selectedMember) {
    const memberPeriodShifts = shifts
      .filter(
        (s) => s.memberId === selectedMember.id && s.payPeriodStart === period.startKey,
      )
      .sort((a, b) => b.clockInMs - a.clockInMs);
    const totalMins = memberPeriodShifts.reduce(
      (acc, s) => (s.status === 'completed' ? acc + s.durationMinutes : acc),
      0,
    );

    return (
      <div key={`history-${selectedMember.id}`} className={`max-w-lg mx-auto ${stepAnimClass}`}>
        <div className="flex items-center justify-between mb-4">
          <button
            type="button"
            onClick={() => goToStep('action', 'back')}
            className="tap-scale-sm min-h-[44px] px-3 -ml-3 inline-flex items-center gap-2 rounded-xl text-sm font-semibold text-[#475467] hover:text-[#101828] hover:bg-[#EAECEF]/60"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Back
          </button>
          <button
            type="button"
            onClick={() => onAddHours(selectedMember.id)}
            className="tap-scale-sm min-h-[44px] px-4 rounded-xl bg-[#D95D1E] hover:bg-[#BE4E17] text-white text-sm font-semibold inline-flex items-center gap-1.5"
          >
            <CalendarPlus className="w-4 h-4" aria-hidden="true" />
            Add hours
          </button>
        </div>

        <section className="bg-white border border-[#E4E7EC] rounded-3xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#EAECF0]">
            <div>
              <h1 className="font-display text-xl font-bold text-[#101828]">
                {selectedMember.name}&apos;s hours
              </h1>
              <p className="mt-0.5 font-mono text-xs text-[#667085] tabular-nums">
                {formatHoursDecimal(totalMins)} hrs this period
              </p>
            </div>
            <PeriodSwitcher
              period={period}
              onPrev={onPrevPeriod}
              onNext={onNextPeriod}
              onJumpCurrent={onJumpCurrentPeriod}
              compact
            />
          </div>

          {memberPeriodShifts.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-sm font-medium text-[#344054]">
                No hours saved for {period.shortLabel}
              </p>
              <p className="mt-1 text-xs text-[#667085]">
                Tap Add hours to enter a missed shift or hours from this period.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#EAECF0]">
              {memberPeriodShifts.map((shift) => {
                const isActive = shift.status === 'active';
                return (
                  <button
                    key={shift.id}
                    type="button"
                    onClick={() => onEditShift(shift)}
                    className="tap-scale-sm w-full min-h-[60px] py-3 px-2 -mx-2 rounded-xl hover:bg-[#F7F8FA] flex items-center justify-between gap-3 text-left"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#101828]">
                        {formatDateShort(shift.clockInMs)}
                        <span className="ml-2 text-xs font-medium text-[#667085]">
                          {shift.shiftType === 'morning' ? 'Morning' : 'Night'}
                        </span>
                      </p>
                      <p className="mt-0.5 text-xs text-[#667085] truncate">
                        <span className="font-mono tabular-nums">
                          {formatTimeShort(shift.clockInMs)} –{' '}
                          {isActive ? 'Open' : formatTimeShort(shift.clockOutMs)}
                        </span>
                        {shift.notes ? ` · ${shift.notes}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`font-mono text-sm font-semibold tabular-nums ${
                          isActive ? 'text-[#15803D]' : 'text-[#101828]'
                        }`}
                      >
                        {isActive ? 'Live' : `${formatHoursDecimal(shift.durationMinutes)}h`}
                      </span>
                      <Pencil className="w-4 h-4 text-[#98A2B3]" aria-hidden="true" />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>
    );
  }

  // ── Guided 3-Step Flow: New Person Registration ──
  if (step === 'new-name' || step === 'new-contact' || step === 'new-shift') {
    const stepIndex = step === 'new-name' ? 1 : step === 'new-contact' ? 2 : 3;

    return (
      <div key={step} className={`max-w-lg mx-auto ${stepAnimClass}`}>
        <div className="flex items-center justify-between mb-4">
          <button
            type="button"
            onClick={() => {
              if (step === 'new-name') goToStep('roster', 'back');
              else if (step === 'new-contact') goToStep('new-name', 'back');
              else goToStep('new-contact', 'back');
            }}
            className="tap-scale-sm min-h-[44px] px-3 -ml-3 inline-flex items-center gap-2 rounded-xl text-sm font-semibold text-[#475467] hover:text-[#101828] hover:bg-[#EAECEF]/60"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Back
          </button>

          <div
            aria-label={`Step ${stepIndex} of 3`}
            className="flex items-center gap-1.5"
          >
            {[1, 2, 3].map((idx) => (
              <span
                key={idx}
                className={`h-1.5 rounded-full transition-colors ${
                  idx <= stepIndex ? 'w-7 bg-[#D95D1E]' : 'w-4 bg-[#D0D5DD]'
                }`}
              />
            ))}
          </div>
        </div>

        <section className="bg-white border border-[#E4E7EC] rounded-3xl p-6 sm:p-8">
          {step === 'new-name' && (
            <form onSubmit={handleNameNext} className="space-y-5">
              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#101828]">
                  What&apos;s your name?
                </h1>
                <p className="mt-1.5 text-sm text-[#667085]">
                  Enter your full name so it stays on the truck tablet.
                </p>
              </div>

              <div>
                <label htmlFor="wizard-name" className="block text-xs font-medium text-[#344054] mb-1.5">
                  Full name
                </label>
                <input
                  ref={nameInputRef}
                  id="wizard-name"
                  type="text"
                  maxLength={60}
                  autoComplete="name"
                  required
                  value={regName}
                  onChange={(e) => {
                    setRegName(e.target.value);
                    if (regError) setRegError('');
                  }}
                  placeholder="Enter your name"
                  className="w-full min-h-[54px] px-4 rounded-2xl border border-[#D0D5DD] bg-white text-base text-[#101828] placeholder:text-[#98A2B3]"
                />
              </div>

              <div>
                <label htmlFor="wizard-role" className="block text-xs font-medium text-[#344054] mb-1.5">
                  Role (optional)
                </label>
                <input
                  id="wizard-role"
                  type="text"
                  maxLength={40}
                  value={regRole}
                  onChange={(e) => setRegRole(e.target.value)}
                  placeholder="e.g. Grill, Window, Prep"
                  className="w-full min-h-[50px] px-4 rounded-2xl border border-[#D0D5DD] bg-white text-base text-[#101828] placeholder:text-[#98A2B3]"
                />
              </div>

              {regError && (
                <p role="alert" className="text-sm font-medium text-[#B42318]">
                  {regError}
                </p>
              )}

              <button
                type="submit"
                className="tap-scale w-full min-h-[58px] px-6 rounded-2xl bg-[#101828] hover:bg-[#1D2939] text-white text-base font-bold inline-flex items-center justify-center gap-2"
              >
                Continue
                <ArrowRight className="w-5 h-5" aria-hidden="true" />
              </button>
            </form>
          )}

          {step === 'new-contact' && (
            <form onSubmit={handleContactNext} className="space-y-5">
              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#101828]">
                  Phone & email
                </h1>
                <p className="mt-1.5 text-sm text-[#667085]">
                  Hi {regName.trim() || 'there'} — add your phone and email so your manager has it on your timecard.
                </p>
              </div>

              <div>
                <label htmlFor="wizard-phone" className="block text-xs font-medium text-[#344054] mb-1.5">
                  Phone number
                </label>
                <input
                  ref={phoneInputRef}
                  id="wizard-phone"
                  type="tel"
                  inputMode="tel"
                  maxLength={30}
                  autoComplete="tel"
                  required
                  value={regPhone}
                  onChange={(e) => {
                    setRegPhone(e.target.value);
                    if (regError) setRegError('');
                  }}
                  placeholder="(555) 123-4567"
                  className="w-full min-h-[54px] px-4 rounded-2xl border border-[#D0D5DD] bg-white text-base text-[#101828] placeholder:text-[#98A2B3]"
                />
              </div>

              <div>
                <label htmlFor="wizard-email" className="block text-xs font-medium text-[#344054] mb-1.5">
                  Email address
                </label>
                <input
                  id="wizard-email"
                  type="email"
                  inputMode="email"
                  maxLength={120}
                  autoComplete="email"
                  required
                  value={regEmail}
                  onChange={(e) => {
                    setRegEmail(e.target.value);
                    if (regError) setRegError('');
                  }}
                  placeholder="you@email.com"
                  className="w-full min-h-[54px] px-4 rounded-2xl border border-[#D0D5DD] bg-white text-base text-[#101828] placeholder:text-[#98A2B3]"
                />
              </div>

              {regError && (
                <p role="alert" className="text-sm font-medium text-[#B42318]">
                  {regError}
                </p>
              )}

              <button
                type="submit"
                className="tap-scale w-full min-h-[58px] px-6 rounded-2xl bg-[#101828] hover:bg-[#1D2939] text-white text-base font-bold inline-flex items-center justify-center gap-2"
              >
                Continue
                <ArrowRight className="w-5 h-5" aria-hidden="true" />
              </button>
            </form>
          )}

          {step === 'new-shift' && (
            <div className="space-y-6">
              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#101828]">
                  Pick your shift
                </h1>
                <p className="mt-1.5 text-sm text-[#667085]">
                  Starting now at{' '}
                  <span className="font-mono tabular-nums text-[#101828] font-medium">
                    {nowTimeLabel}
                  </span>
                </p>
              </div>

              <div
                role="group"
                aria-label="Choose shift type"
                className="grid grid-cols-2 gap-3"
              >
                <button
                  type="button"
                  aria-pressed={shiftType === 'morning'}
                  onClick={() => setShiftType('morning')}
                  className={`tap-scale min-h-[96px] p-4 rounded-2xl border flex flex-col items-center justify-center gap-2 text-sm font-bold ${
                    shiftType === 'morning'
                      ? 'bg-[#FEF3E6] border-[#D95D1E] text-[#101828]'
                      : 'bg-[#F7F8FA] border-[#E4E7EC] text-[#475467] hover:bg-[#F2F4F7]'
                  }`}
                >
                  <Sun
                    className={`w-6 h-6 ${
                      shiftType === 'morning' ? 'text-[#D95D1E]' : 'text-[#667085]'
                    }`}
                    aria-hidden="true"
                  />
                  Morning shift
                </button>
                <button
                  type="button"
                  aria-pressed={shiftType === 'night'}
                  onClick={() => setShiftType('night')}
                  className={`tap-scale min-h-[96px] p-4 rounded-2xl border flex flex-col items-center justify-center gap-2 text-sm font-bold ${
                    shiftType === 'night'
                      ? 'bg-[#101828] border-[#101828] text-white'
                      : 'bg-[#F7F8FA] border-[#E4E7EC] text-[#475467] hover:bg-[#F2F4F7]'
                  }`}
                >
                  <Moon
                    className={`w-6 h-6 ${
                      shiftType === 'night' ? 'text-white' : 'text-[#667085]'
                    }`}
                    aria-hidden="true"
                  />
                  Night shift
                </button>
              </div>

              {showNoteInput ? (
                <div>
                  <label htmlFor="wizard-note" className="sr-only">
                    Shift note
                  </label>
                  <input
                    id="wizard-note"
                    type="text"
                    maxLength={200}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder={
                      shiftType === 'morning' ? 'e.g. Prep & opening' : 'e.g. Evening event'
                    }
                    className="w-full min-h-[50px] px-4 rounded-2xl border border-[#D0D5DD] bg-white text-base text-[#101828] placeholder:text-[#98A2B3]"
                  />
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowNoteInput(true)}
                  className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 text-xs font-medium text-[#667085] hover:text-[#101828]"
                >
                  <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                  Add a shift note
                </button>
              )}

              {regError && (
                <p role="alert" className="text-sm font-medium text-[#B42318]">
                  {regError}
                </p>
              )}

              <button
                type="button"
                onClick={handleCompleteNewPerson}
                className="tap-scale w-full min-h-[62px] px-6 rounded-2xl bg-[#D95D1E] hover:bg-[#BE4E17] text-white text-lg font-bold"
              >
                Save & clock in
              </button>
            </div>
          )}
        </section>
      </div>
    );
  }

  // ── Home Step: Clean Roster Grid or Single Welcoming Start Button ──
  return (
    <div key="step-roster" className="space-y-8 animate-view-enter">
      {/* Calm Live Clock Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#E4E7EC]">
        <div>
          <p className="text-sm font-medium text-[#667085]">
            {truckName}
            <span aria-hidden="true" className="mx-2 text-[#98A2B3]">·</span>
            {nowDateLabel}
          </p>
          <h1 className="mt-1 font-mono text-4xl sm:text-5xl font-bold tracking-tight text-[#101828] tabular-nums leading-none">
            {nowTimeLabel}
          </h1>
        </div>

        <div className="flex flex-col sm:items-end gap-1.5">
          <p className="text-xs text-[#667085]">
            Pay period turns in{' '}
            <span className="font-semibold text-[#101828]">{period.turnInLabel}</span>
          </p>
          <PeriodSwitcher
            period={period}
            onPrev={onPrevPeriod}
            onNext={onNextPeriod}
            onJumpCurrent={onJumpCurrentPeriod}
            compact
          />
        </div>
      </div>

      {activeCrew.length === 0 ? (
        <section className="max-w-lg mx-auto py-8 sm:py-12">
          <div className="bg-white border border-[#E4E7EC] rounded-3xl p-8 sm:p-10 text-center">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#101828] [text-wrap:balance]">
              Ready to clock in?
            </h2>
            <p className="mt-2.5 text-sm sm:text-base text-[#667085] max-w-sm mx-auto">
              Tap below to enter your name, phone, and email once and start your shift.
            </p>
            <button
              type="button"
              onClick={handleStartNewPerson}
              className="tap-scale mt-8 w-full min-h-[64px] px-6 rounded-2xl bg-[#D95D1E] hover:bg-[#BE4E17] text-white text-lg font-bold inline-flex items-center justify-center gap-2.5"
            >
              <UserPlus className="w-5 h-5" aria-hidden="true" />
              Check in for shift
            </button>
            <p className="mt-4 text-xs text-[#98A2B3]">
              Pay period: <span className="font-mono tabular-nums">{period.shortLabel}</span> · Saved on this device
            </p>
          </div>
        </section>
      ) : (
        <section aria-labelledby="tap-name-heading" className="space-y-4">
          <h2
            id="tap-name-heading"
            className="font-display text-lg font-bold text-[#101828]"
          >
            Tap your name
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
            {activeCrew.map((member) => {
              const memberActiveShift = activeShiftByMember.get(member.id);
              const periodMinutes = periodMinutesByMember.get(member.id) ?? 0;
              const palette = COLOR_STYLES[member.colorKey] ?? COLOR_STYLES.slate;
              const elapsedMs = memberActiveShift
                ? Math.max(0, nowMs - memberActiveShift.clockInMs)
                : 0;

              return (
                <button
                  key={member.id}
                  type="button"
                  onClick={() => handleOpenMember(member)}
                  className={`tap-scale w-full min-h-[92px] sm:min-h-[108px] p-4 sm:p-5 rounded-2xl border text-left flex items-center gap-4 ${
                    memberActiveShift
                      ? 'bg-white border-[#15803D]/50 hover:border-[#15803D]'
                      : 'bg-white border-[#E4E7EC] hover:border-[#101828]/40'
                  }`}
                >
                  <div
                    className={`w-13 h-13 rounded-full flex items-center justify-center font-display text-base font-bold shrink-0 ${palette.bg} ${palette.text}`}
                  >
                    {getInitials(member.name)}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-display text-lg font-bold text-[#101828] truncate">
                        {member.name}
                      </span>
                      <span className="font-mono text-xs text-[#667085] tabular-nums shrink-0">
                        {formatHoursDecimal(periodMinutes)}h
                      </span>
                    </div>

                    <p
                      className={`mt-1 text-xs font-semibold tabular-nums ${
                        memberActiveShift ? 'text-[#15803D]' : 'text-[#667085]'
                      }`}
                    >
                      {memberActiveShift ? (
                        <>
                          {memberActiveShift.shiftType === 'morning' ? 'AM' : 'PM'} ·{' '}
                          <span className="font-mono">{formatElapsedTimer(elapsedMs)}</span>
                        </>
                      ) : (
                        member.role || 'Tap to clock in'
                      )}
                    </p>
                  </div>
                </button>
              );
            })}

            <button
              type="button"
              onClick={handleStartNewPerson}
              className="tap-scale min-h-[92px] sm:min-h-[108px] p-5 rounded-2xl border-2 border-dashed border-[#D0D5DD] hover:border-[#98A2B3] bg-white/50 hover:bg-white flex items-center justify-center gap-2.5 text-base font-semibold text-[#475467] hover:text-[#101828]"
            >
              <UserPlus className="w-5 h-5" aria-hidden="true" />
              New person
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
