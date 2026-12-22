import { useEffect, useState, type FormEvent } from 'react';
import { Moon, Sun, Trash2, X } from 'lucide-react';
import type { CrewMember, ShiftRecord, ShiftType } from '../types';
import {
  computeDurationMinutes,
  formatHoursDecimal,
  formatHoursHuman,
  fromDateTimeLocalValue,
  toDateKey,
  toDateTimeLocalValue,
  validateManualHoursInput,
  validateShiftInput,
} from '../utils/timeUtils';

type EntryMode = 'hours' | 'times';

const QUICK_HOUR_PRESETS = ['4', '5', '6', '7', '8', '10'];

interface ShiftModalProps {
  open: boolean;
  editingShift: ShiftRecord | null;
  crew: CrewMember[];
  defaultMemberId: string;
  defaultDateKey?: string | null;
  anchorDateKey: string;
  onClose: () => void;
  onSave: (payload: {
    id: string | null;
    memberId: string;
    shiftType: ShiftType;
    clockInMs: number;
    clockOutMs: number;
    durationMinutes: number;
    payPeriodStart: string;
    notes: string;
  }) => Promise<void> | void;
  onDelete?: (shift: ShiftRecord) => Promise<void> | void;
}

export function ShiftModal({
  open,
  editingShift,
  crew,
  defaultMemberId,
  defaultDateKey = null,
  anchorDateKey,
  onClose,
  onSave,
  onDelete,
}: ShiftModalProps) {
  const [entryMode, setEntryMode] = useState<EntryMode>('hours');
  const [memberId, setMemberId] = useState('');
  const [shiftType, setShiftType] = useState<ShiftType>('morning');

  // Quick "Total hours" inputs
  const [dateKey, setDateKey] = useState('');
  const [hoursRaw, setHoursRaw] = useState('');

  // Exact "Start & end" inputs
  const [clockInValue, setClockInValue] = useState('');
  const [clockOutValue, setClockOutValue] = useState('');

  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    setSaving(false);
    setConfirmingDelete(false);

    if (editingShift) {
      setMemberId(editingShift.memberId);
      setShiftType(editingShift.shiftType);
      setClockInValue(toDateTimeLocalValue(editingShift.clockInMs));
      setClockOutValue(
        toDateTimeLocalValue(
          editingShift.status === 'completed' ? editingShift.clockOutMs : Date.now(),
        ),
      );
      setDateKey(toDateKey(new Date(editingShift.clockInMs)));
      const hrs =
        editingShift.status === 'completed'
          ? Number((editingShift.durationMinutes / 60).toFixed(2))
          : Number(
              (
                Math.max(0, Date.now() - editingShift.clockInMs) / 3_600_000
              ).toFixed(2),
            );
      setHoursRaw(hrs > 0 ? String(hrs) : '');
      // Active shifts where someone forgot to clock out open on exact Start & end
      setEntryMode(editingShift.status === 'active' ? 'times' : 'hours');
      setNotes(editingShift.notes);
    } else {
      const targetDate = defaultDateKey || toDateKey(new Date());
      const [y, m, d] = targetDate.split('-').map(Number);
      const base = new Date(y, (m ?? 1) - 1, d ?? 1, 6, 30, 0, 0);
      const end = new Date(base);
      end.setHours(13, 30, 0, 0);
      const activeFallback = crew.find((c) => c.active)?.id ?? crew[0]?.id ?? '';
      setMemberId(defaultMemberId || activeFallback);
      setShiftType('morning');
      setDateKey(targetDate);
      setHoursRaw('');
      setClockInValue(toDateTimeLocalValue(base.getTime()));
      setClockOutValue(toDateTimeLocalValue(end.getTime()));
      setEntryMode('hours');
      setNotes('');
    }
  }, [open, editingShift, crew, defaultMemberId, defaultDateKey]);

  if (!open) return null;

  const previewMinutes =
    entryMode === 'times'
      ? (() => {
          const previewIn = fromDateTimeLocalValue(clockInValue);
          const previewOut = fromDateTimeLocalValue(clockOutValue);
          return previewIn !== null && previewOut !== null && previewOut >= previewIn
            ? computeDurationMinutes(previewIn, previewOut)
            : null;
        })()
      : (() => {
          const parsed = Number(hoursRaw.trim());
          return hoursRaw.trim() && !Number.isNaN(parsed) && parsed > 0 && parsed <= 24
            ? Math.round(parsed * 60)
            : null;
        })();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const result =
      entryMode === 'hours'
        ? validateManualHoursInput({
            memberId,
            dateKey,
            shiftType,
            hoursRaw,
            notes,
            anchorDateKey,
          })
        : validateShiftInput({
            memberId,
            clockInValue,
            clockOutValue,
            notes,
            anchorDateKey,
          });

    if (!result.valid) {
      setError(result.error);
      return;
    }

    setError('');
    setSaving(true);
    try {
      let saveClockInMs = result.clockInMs;
      let saveClockOutMs = result.clockOutMs;
      if (editingShift && editingShift.status === 'completed' && entryMode === 'hours') {
        const origStart = new Date(editingShift.clockInMs);
        const [y, m, d] = dateKey.split('-').map(Number);
        if (y && m && d) {
          const preservedStart = new Date(
            y,
            m - 1,
            d,
            origStart.getHours(),
            origStart.getMinutes(),
            0,
            0,
          );
          saveClockInMs = preservedStart.getTime();
          saveClockOutMs = saveClockInMs + result.durationMinutes * 60_000;
        }
      }
      await onSave({
        id: editingShift ? editingShift.id : null,
        memberId,
        shiftType,
        clockInMs: saveClockInMs,
        clockOutMs: saveClockOutMs,
        durationMinutes: result.durationMinutes,
        payPeriodStart: result.payPeriodStart,
        notes: result.notes,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save hours.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteClick = async () => {
    if (!editingShift || !onDelete) return;
    if (!confirmingDelete) {
      setConfirmingDelete(true);
      return;
    }
    await onDelete(editingShift);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#101828]/45 backdrop-blur-[2px] sm:p-4 animate-backdrop-fade"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="shift-modal-title"
        className="w-full max-w-lg bg-white border border-[#E4E7EC] rounded-t-3xl sm:rounded-3xl shadow-xl overflow-hidden animate-sheet-rise pb-safe max-h-[92vh] flex flex-col"
      >
        <div className="sm:hidden pt-3 pb-1 flex justify-center shrink-0" aria-hidden="true">
          <span className="w-10 h-1.5 rounded-full bg-[#D0D5DD]" />
        </div>
        <div className="flex items-center justify-between px-6 py-3.5 sm:py-4 border-b border-[#E4E7EC] shrink-0">
          <h2 id="shift-modal-title" className="font-display text-lg font-bold text-[#101828]">
            {editingShift
              ? editingShift.status === 'active'
                ? 'Fix open shift'
                : 'Edit hours'
              : 'Add hours'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close hours form"
            className="tap-scale-sm min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#667085] hover:text-[#101828] hover:bg-[#F2F4F7]"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 overflow-y-auto">
          {/* Entry Mode Toggle: Total hours vs Exact start & end */}
          <div
            role="group"
            aria-label="Choose how to enter hours"
            className="grid grid-cols-2 gap-1 p-1 bg-[#EAECEF] rounded-xl"
          >
            <button
              type="button"
              aria-pressed={entryMode === 'hours'}
              onClick={() => {
                setEntryMode('hours');
                setError('');
              }}
              className={`tap-scale-sm min-h-[40px] px-3 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap ${
                entryMode === 'hours'
                  ? 'bg-white text-[#101828] shadow-xs'
                  : 'text-[#475467] hover:text-[#101828]'
              }`}
            >
              Total hours
            </button>
            <button
              type="button"
              aria-pressed={entryMode === 'times'}
              onClick={() => {
                setEntryMode('times');
                setError('');
              }}
              className={`tap-scale-sm min-h-[40px] px-3 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap ${
                entryMode === 'times'
                  ? 'bg-white text-[#101828] shadow-xs'
                  : 'text-[#475467] hover:text-[#101828]'
              }`}
            >
              Start &amp; end time
            </button>
          </div>

          <div>
            <label
              htmlFor="shift-member"
              className="block text-xs font-medium text-[#344054] mb-1.5"
            >
              Crew member
            </label>
            <select
              id="shift-member"
              value={memberId}
              onChange={(e) => setMemberId(e.target.value)}
              disabled={Boolean(editingShift)}
              className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#D0D5DD] bg-white text-sm font-medium text-[#101828] disabled:bg-[#F2F4F7] disabled:text-[#667085]"
            >
              {crew.length === 0 && <option value="">No crew members yet</option>}
              {crew.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.name}
                  {member.role ? ` — ${member.role}` : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <span className="block text-xs font-medium text-[#344054] mb-1.5">
              Shift
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                aria-pressed={shiftType === 'morning'}
                onClick={() => setShiftType('morning')}
                className={`tap-scale-sm min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border text-sm font-semibold ${
                  shiftType === 'morning'
                    ? 'bg-[#FEF3E6] border-[#D95D1E] text-[#101828]'
                    : 'bg-[#F7F8FA] border-[#E4E7EC] text-[#475467]'
                }`}
              >
                <Sun
                  className={`w-4 h-4 ${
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
                className={`tap-scale-sm min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border text-sm font-semibold ${
                  shiftType === 'night'
                    ? 'bg-[#101828] border-[#101828] text-white'
                    : 'bg-[#F7F8FA] border-[#E4E7EC] text-[#475467]'
                }`}
              >
                <Moon
                  className={`w-4 h-4 ${
                    shiftType === 'night' ? 'text-white' : 'text-[#667085]'
                  }`}
                  aria-hidden="true"
                />
                Night shift
              </button>
            </div>
          </div>

          {entryMode === 'hours' ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="shift-date"
                    className="block text-xs font-medium text-[#344054] mb-1.5"
                  >
                    Date worked
                  </label>
                  <input
                    id="shift-date"
                    type="date"
                    value={dateKey}
                    onChange={(e) => setDateKey(e.target.value)}
                    required
                    className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#D0D5DD] bg-white text-sm font-mono text-[#101828]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="shift-total-hours"
                    className="block text-xs font-medium text-[#344054] mb-1.5"
                  >
                    Hours worked
                  </label>
                  <input
                    id="shift-total-hours"
                    type="number"
                    inputMode="decimal"
                    min="0.01"
                    max="24"
                    step="0.01"
                    placeholder="e.g. 6.5"
                    value={hoursRaw}
                    onChange={(e) => {
                      setHoursRaw(e.target.value);
                      if (error) setError('');
                    }}
                    required
                    className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#D0D5DD] bg-white text-base font-mono font-semibold text-[#101828] placeholder:text-[#98A2B3] placeholder:font-normal"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2" aria-label="Quick hour choices">
                {QUICK_HOUR_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setHoursRaw(preset);
                      if (error) setError('');
                    }}
                    className={`tap-scale-sm min-h-[40px] px-3.5 rounded-lg border text-xs font-mono font-semibold ${
                      hoursRaw === preset
                        ? 'bg-[#101828] border-[#101828] text-white'
                        : 'bg-[#F7F8FA] border-[#E4E7EC] text-[#344054] hover:bg-[#EAECEF]'
                    }`}
                  >
                    {preset}h
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="shift-clock-in"
                  className="block text-xs font-medium text-[#344054] mb-1.5"
                >
                  Clock in
                </label>
                <input
                  id="shift-clock-in"
                  type="datetime-local"
                  value={clockInValue}
                  onChange={(e) => setClockInValue(e.target.value)}
                  required
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#D0D5DD] bg-white text-sm font-mono text-[#101828]"
                />
              </div>

              <div>
                <label
                  htmlFor="shift-clock-out"
                  className="block text-xs font-medium text-[#344054] mb-1.5"
                >
                  Clock out
                </label>
                <input
                  id="shift-clock-out"
                  type="datetime-local"
                  value={clockOutValue}
                  onChange={(e) => setClockOutValue(e.target.value)}
                  required
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#D0D5DD] bg-white text-sm font-mono text-[#101828]"
                />
              </div>
            </div>
          )}

          {previewMinutes !== null && (
            <p className="text-xs text-[#475467]">
              Total to save:{' '}
              <span className="font-mono font-semibold text-[#101828] tabular-nums">
                {formatHoursDecimal(previewMinutes)} hrs
              </span>{' '}
              <span className="text-[#667085]">({formatHoursHuman(previewMinutes)})</span>
            </p>
          )}

          <div>
            <label
              htmlFor="shift-notes"
              className="block text-xs font-medium text-[#344054] mb-1.5"
            >
              Notes (optional)
            </label>
            <input
              id="shift-notes"
              type="text"
              maxLength={200}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Forgot to clock in, last week hours"
              className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#D0D5DD] bg-white text-sm text-[#101828] placeholder:text-[#98A2B3]"
            />
          </div>

          {error && (
            <p role="alert" className="text-sm font-medium text-[#B42318]">
              {error}
            </p>
          )}

          <div className="flex items-center justify-between gap-3 pt-3 border-t border-[#EAECF0]">
            {editingShift && onDelete ? (
              <button
                type="button"
                onClick={handleDeleteClick}
                className={`tap-scale-sm min-h-[48px] px-3.5 rounded-xl inline-flex items-center gap-1.5 text-sm font-semibold ${
                  confirmingDelete
                    ? 'bg-[#D92D20] text-white'
                    : 'text-[#B42318] hover:bg-[#FEF3F2]'
                }`}
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                {confirmingDelete ? 'Confirm delete' : 'Delete'}
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="tap-scale-sm min-h-[48px] px-4 rounded-xl text-sm font-semibold text-[#475467] hover:bg-[#F2F4F7]"
              >
                Cancel
              </button>
            )}

            <button
              type="submit"
              disabled={saving}
              className="tap-scale flex-1 sm:flex-initial min-h-[48px] px-6 rounded-xl bg-[#D95D1E] hover:bg-[#BE4E17] text-white text-sm font-bold disabled:opacity-60"
            >
              {saving ? 'Saving...' : editingShift ? 'Save changes' : 'Save hours'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
