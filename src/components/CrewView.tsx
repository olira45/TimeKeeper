import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Archive, Check, Copy, Download, Moon, Pencil, RotateCcw, Share2, Sun, Upload } from 'lucide-react';
import type { ColorKey, CrewMember, ShiftRecord, ShiftType, WorkspaceConfig } from '../types';
import { parseBackupState, type LocalState } from '../lib/storage';
import {
  COLOR_STYLES,
  formatHoursDecimal,
  getInitials,
  isThursday,
  validateCrewInput,
} from '../utils/timeUtils';
import { PWAInstallButton } from './PWAInstallButton';

interface CrewViewProps {
  workspace: WorkspaceConfig;
  crew: CrewMember[];
  shifts: ShiftRecord[];
  currentPeriodStart: string;
  onAddCrew: (input: {
    name: string;
    phone: string;
    email: string;
    role: string;
    defaultShift: ShiftType;
    colorKey: ColorKey;
    hourlyRate: number;
  }) => Promise<void> | void;
  onUpdateCrew: (
    memberId: string,
    input: {
      name: string;
      phone: string;
      email: string;
      role: string;
      defaultShift: ShiftType;
      colorKey: ColorKey;
      hourlyRate: number;
    },
  ) => Promise<void> | void;
  onToggleArchive: (member: CrewMember) => Promise<void> | void;
  onUpdateWorkspace: (updates: { truckName: string; payPeriodAnchor: string }) => Promise<void> | void;
  onImportBackup: (state: LocalState) => void;
}

const COLOR_OPTIONS: { key: ColorKey; label: string }[] = [
  { key: 'amber', label: 'Amber' },
  { key: 'teal', label: 'Teal' },
  { key: 'indigo', label: 'Indigo' },
  { key: 'rose', label: 'Rose' },
  { key: 'slate', label: 'Slate' },
  { key: 'stone', label: 'Stone' },
];

export function CrewView({
  workspace,
  crew,
  shifts,
  currentPeriodStart,
  onAddCrew,
  onUpdateCrew,
  onToggleArchive,
  onUpdateWorkspace,
  onImportBackup,
}: CrewViewProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('');
  const [defaultShift, setDefaultShift] = useState<ShiftType>('morning');
  const [colorKey, setColorKey] = useState<ColorKey>(
    () => COLOR_OPTIONS[crew.length % COLOR_OPTIONS.length].key,
  );
  const [hourlyRateRaw, setHourlyRateRaw] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [truckName, setTruckName] = useState(workspace.truckName);
  const [anchorDate, setAnchorDate] = useState(workspace.payPeriodAnchor);
  const [settingsMsg, setSettingsMsg] = useState('');
  const [settingsErr, setSettingsErr] = useState('');
  const [backupMsg, setBackupMsg] = useState('');
  const [backupErr, setBackupErr] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const appHost =
    typeof window !== 'undefined' ? window.location.hostname : '';
  const appLink =
    typeof window !== 'undefined' ? `${window.location.origin}/` : '';
  const isPrivatePreview =
    /^ais-(dev|pre)-/.test(appHost) || appHost.includes('aistudio.google.com');
  const canShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const periodMinutesByMember = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of shifts) {
      if (s.status === 'completed' && s.payPeriodStart === currentPeriodStart) {
        map.set(s.memberId, (map.get(s.memberId) ?? 0) + s.durationMinutes);
      }
    }
    return map;
  }, [shifts, currentPeriodStart]);

  const activeCrew = useMemo(
    () => crew.filter((m) => m.active).sort((a, b) => a.name.localeCompare(b.name)),
    [crew],
  );
  const archivedCrew = useMemo(
    () => crew.filter((m) => !m.active).sort((a, b) => a.name.localeCompare(b.name)),
    [crew],
  );

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setPhone('');
    setEmail('');
    setRole('');
    setDefaultShift('morning');
    setColorKey(COLOR_OPTIONS[crew.length % COLOR_OPTIONS.length].key);
    setHourlyRateRaw('');
    setFormError('');
  };

  const handleEditClick = (member: CrewMember) => {
    setEditingId(member.id);
    setName(member.name);
    setPhone(member.phone);
    setEmail(member.email);
    setRole(member.role);
    setDefaultShift(member.defaultShift);
    setColorKey(member.colorKey);
    setHourlyRateRaw(member.hourlyRate > 0 ? String(member.hourlyRate) : '');
    setFormError('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const validation = validateCrewInput({ name, phone, email, role, hourlyRateRaw });
    if (!validation.valid) {
      setFormError(validation.error);
      return;
    }

    setFormError('');
    setSaving(true);
    try {
      const payload = {
        name: validation.name,
        phone: validation.phone,
        email: validation.email,
        role: validation.role,
        defaultShift,
        colorKey,
        hourlyRate: validation.hourlyRate,
      };
      if (editingId) {
        await onUpdateCrew(editingId, payload);
      } else {
        await onAddCrew(payload);
      }
      resetForm();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save crew member.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = truckName.trim();
    if (!trimmedName) {
      setSettingsErr('Please enter a food truck name.');
      setSettingsMsg('');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(anchorDate)) {
      setSettingsErr('Please select a valid start date.');
      setSettingsMsg('');
      return;
    }
    setSettingsErr('');
    await onUpdateWorkspace({ truckName: trimmedName, payPeriodAnchor: anchorDate });
    setSettingsMsg(
      isThursday(anchorDate)
        ? 'Schedule settings saved.'
        : 'Saved. Note: selected anchor date is not a Thursday.',
    );
    window.setTimeout(() => setSettingsMsg(''), 4000);
  };

  const handleExportBackup = () => {
    const payload: LocalState = { workspace, crew, shifts };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `truckclock-backup-${dateStamp}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setBackupErr('');
    setBackupMsg('Backup file downloaded.');
    window.setTimeout(() => setBackupMsg(''), 4000);
  };

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseBackupState(text);
      if (!parsed) {
        setBackupErr('That file is not a valid TruckClock backup.');
        setBackupMsg('');
        return;
      }
      onImportBackup(parsed);
      setTruckName(parsed.workspace.truckName);
      setAnchorDate(parsed.workspace.payPeriodAnchor);
      setBackupErr('');
      setBackupMsg(`Restored ${parsed.crew.length} crew and ${parsed.shifts.length} shifts.`);
      window.setTimeout(() => setBackupMsg(''), 5000);
    } catch {
      setBackupErr('Could not read that backup file.');
      setBackupMsg('');
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(appLink);
      setCopiedLink(true);
      setBackupErr('');
      setBackupMsg('App link copied — paste it in a text or email to your manager.');
      window.setTimeout(() => {
        setCopiedLink(false);
        setBackupMsg('');
      }, 3500);
    } catch {
      setBackupErr('Tap and hold the link box above to copy it.');
    }
  };

  const handleShareLink = async () => {
    if (!canShare) {
      await handleCopyLink();
      return;
    }
    try {
      await navigator.share({
        title: `${workspace.truckName} — TruckClock`,
        text: 'Open TruckClock and tap Install / Add to Home Screen to download it as an offline app.',
        url: appLink,
      });
    } catch {
      // User dismissed share sheet
    }
  };

  return (
    <div className="space-y-8">
      <div className="pb-6 border-b border-[#E4E7EC]">
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#101828]">
          Crew & Schedule
        </h1>
        <p className="mt-1.5 text-sm text-[#475467]">
          Manage everyone who clocks in on {workspace.truckName} and your two-week Thursday pay cycle.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.35fr] gap-8 items-start">
        {/* Add / Edit Form */}
        <section
          aria-labelledby="crew-form-heading"
          className="bg-white border border-[#E4E7EC] rounded-xl p-6"
        >
          <h2 id="crew-form-heading" className="font-display text-base font-semibold text-[#101828]">
            {editingId ? 'Edit crew member' : 'Add crew member'}
          </h2>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label htmlFor="crew-name" className="block text-xs font-medium text-[#344054] mb-1.5">
                Full name
              </label>
              <input
                id="crew-name"
                type="text"
                maxLength={60}
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter full name"
                className="w-full min-h-[44px] px-3.5 rounded-lg border border-[#D0D5DD] bg-white text-sm text-[#101828] placeholder:text-[#98A2B3]"
              />
            </div>

            <div>
              <label htmlFor="crew-phone" className="block text-xs font-medium text-[#344054] mb-1.5">
                Phone number
              </label>
              <input
                id="crew-phone"
                type="tel"
                maxLength={30}
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="(555) 123-4567"
                className="w-full min-h-[44px] px-3.5 rounded-lg border border-[#D0D5DD] bg-white text-sm text-[#101828] placeholder:text-[#98A2B3]"
              />
            </div>

            <div>
              <label htmlFor="crew-email" className="block text-xs font-medium text-[#344054] mb-1.5">
                Email address
              </label>
              <input
                id="crew-email"
                type="email"
                maxLength={120}
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@email.com"
                className="w-full min-h-[44px] px-3.5 rounded-lg border border-[#D0D5DD] bg-white text-sm text-[#101828] placeholder:text-[#98A2B3]"
              />
            </div>

            <div>
              <label htmlFor="crew-role" className="block text-xs font-medium text-[#344054] mb-1.5">
                Role (optional)
              </label>
              <input
                id="crew-role"
                type="text"
                maxLength={40}
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="e.g. Grill, Window, Prep"
                className="w-full min-h-[44px] px-3.5 rounded-lg border border-[#D0D5DD] bg-white text-sm text-[#101828] placeholder:text-[#98A2B3]"
              />
            </div>

            <div>
              <span className="block text-xs font-medium text-[#344054] mb-1.5">
                Usual shift
              </span>
              <div className="grid grid-cols-2 gap-1 p-1 bg-[#F2F4F7] rounded-lg">
                <button
                  type="button"
                  aria-pressed={defaultShift === 'morning'}
                  onClick={() => setDefaultShift('morning')}
                  className={`min-h-[40px] inline-flex items-center justify-center gap-2 rounded-md text-xs font-medium transition-colors ${
                    defaultShift === 'morning'
                      ? 'bg-white text-[#101828] shadow-xs'
                      : 'text-[#667085] hover:text-[#101828]'
                  }`}
                >
                  <Sun className="w-3.5 h-3.5 text-[#D95D1E]" aria-hidden="true" />
                  Morning
                </button>
                <button
                  type="button"
                  aria-pressed={defaultShift === 'night'}
                  onClick={() => setDefaultShift('night')}
                  className={`min-h-[40px] inline-flex items-center justify-center gap-2 rounded-md text-xs font-medium transition-colors ${
                    defaultShift === 'night'
                      ? 'bg-white text-[#101828] shadow-xs'
                      : 'text-[#667085] hover:text-[#101828]'
                  }`}
                >
                  <Moon className="w-3.5 h-3.5 text-[#344054]" aria-hidden="true" />
                  Night
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="crew-rate" className="block text-xs font-medium text-[#344054] mb-1.5">
                Hourly rate, USD (optional)
              </label>
              <input
                id="crew-rate"
                type="number"
                min="0"
                max="500"
                step="0.25"
                value={hourlyRateRaw}
                onChange={(e) => setHourlyRateRaw(e.target.value)}
                placeholder="0.00"
                className="w-full min-h-[44px] px-3.5 rounded-lg border border-[#D0D5DD] bg-white text-sm font-mono text-[#101828] placeholder:text-[#98A2B3]"
              />
            </div>

            <div>
              <span className="block text-xs font-medium text-[#344054] mb-1.5">
                Initials color
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {COLOR_OPTIONS.map((opt) => {
                  const style = COLOR_STYLES[opt.key];
                  const active = colorKey === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setColorKey(opt.key)}
                      aria-label={`Color ${opt.label}`}
                      aria-pressed={active}
                      className={`w-9 h-9 rounded-full font-display text-xs font-bold transition-all ${style.bg} ${style.text} ${
                        active ? 'ring-2 ring-offset-2 ring-[#101828]' : 'opacity-80 hover:opacity-100'
                      }`}
                    >
                      {getInitials(name || opt.label)}
                    </button>
                  );
                })}
              </div>
            </div>

            {formError && (
              <p role="alert" className="text-sm font-medium text-[#B42318]">
                {formError}
              </p>
            )}

            <div className="flex items-center gap-2 pt-2">
              <button
                type="submit"
                disabled={saving}
                className="tap-scale flex-1 min-h-[48px] px-4 rounded-xl bg-[#D95D1E] hover:bg-[#BE4E17] text-white text-sm font-semibold disabled:opacity-60"
              >
                {saving ? 'Saving...' : editingId ? 'Save changes' : 'Add to crew'}
              </button>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="tap-scale-sm min-h-[48px] px-4 rounded-xl border border-[#D0D5DD] bg-white hover:bg-[#F9FAFB] text-sm font-medium text-[#344054]"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        </section>

        {/* Active Roster */}
        <div className="space-y-6">
          <section aria-labelledby="active-roster-heading">
            <h2
              id="active-roster-heading"
              className="font-display text-base font-semibold text-[#101828] mb-3"
            >
              Active crew ({activeCrew.length})
            </h2>

            {activeCrew.length === 0 ? (
              <p className="text-sm text-[#667085] bg-white border border-dashed border-[#D0D5DD] rounded-xl p-6">
                No active crew members yet. Use the form to add your team.
              </p>
            ) : (
              <div className="bg-white border border-[#E4E7EC] rounded-xl divide-y divide-[#EAECF0]">
                {activeCrew.map((member) => {
                  const palette = COLOR_STYLES[member.colorKey] ?? COLOR_STYLES.slate;
                  const periodMins = periodMinutesByMember.get(member.id) ?? 0;
                  return (
                    <div
                      key={member.id}
                      className="flex items-center justify-between gap-4 px-4 py-3.5"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-full flex items-center justify-center font-display text-xs font-bold shrink-0 ${palette.bg} ${palette.text}`}
                        >
                          {getInitials(member.name)}
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium text-sm text-[#101828] truncate">
                            {member.name}
                          </p>
                          <p className="text-xs text-[#667085] truncate">
                            {member.phone || 'No phone'}
                            <span aria-hidden="true" className="mx-1.5">·</span>
                            {member.email || 'No email'}
                          </p>
                          <p className="text-xs text-[#98A2B3] truncate">
                            {member.role || 'Crew'}
                            <span aria-hidden="true" className="mx-1.5">·</span>
                            {member.defaultShift === 'morning' ? 'Morning' : 'Night'}
                            {member.hourlyRate > 0 ? (
                              <>
                                <span aria-hidden="true" className="mx-1.5">·</span>
                                <span className="font-mono tabular-nums text-[#667085]">
                                  ${member.hourlyRate.toFixed(2)}/hr
                                </span>
                              </>
                            ) : null}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="hidden sm:inline font-mono text-xs text-[#475467] tabular-nums mr-2">
                          {formatHoursDecimal(periodMins)} hrs
                        </span>
                        <button
                          type="button"
                          onClick={() => handleEditClick(member)}
                          aria-label={`Edit ${member.name}`}
                          className="tap-scale-sm min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-[#667085] hover:text-[#101828] hover:bg-[#F2F4F7]"
                        >
                          <Pencil className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleArchive(member)}
                          aria-label={`Archive ${member.name}`}
                          className="tap-scale-sm min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-[#667085] hover:text-[#B42318] hover:bg-[#FEF3F2]"
                        >
                          <Archive className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {archivedCrew.length > 0 && (
            <section aria-labelledby="archived-roster-heading">
              <h2
                id="archived-roster-heading"
                className="font-display text-sm font-semibold text-[#667085] mb-2"
              >
                Archived ({archivedCrew.length})
              </h2>
              <div className="bg-white border border-[#E4E7EC] rounded-xl divide-y divide-[#EAECF0]">
                {archivedCrew.map((member) => (
                  <div
                    key={member.id}
                    className="flex items-center justify-between gap-4 px-4 py-3 text-sm"
                  >
                    <div>
                      <p className="font-medium text-[#475467]">{member.name}</p>
                      <p className="text-xs text-[#98A2B3]">{member.role || 'Crew'}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleArchive(member)}
                      className="tap-scale-sm inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl text-xs font-medium text-[#344054] hover:bg-[#F2F4F7]"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      Restore
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Pay Period Anchor Settings */}
      <section
        aria-labelledby="schedule-settings-heading"
        className="pt-8 border-t border-[#E4E7EC]"
      >
        <h2
          id="schedule-settings-heading"
          className="font-display text-base font-semibold text-[#101828]"
        >
          Truck & biweekly schedule
        </h2>
        <p className="mt-1 text-xs text-[#667085]">
          Time periods run every 14 days from the anchor Thursday date (default Dec 17, 2026 to Dec 31, 2026).
        </p>

        <form
          onSubmit={handleSaveSettings}
          className="mt-4 grid grid-cols-1 sm:grid-cols-[1fr_220px_auto] gap-3 items-end max-w-2xl"
        >
          <div>
            <label htmlFor="truck-name" className="block text-xs font-medium text-[#344054] mb-1.5">
              Truck name
            </label>
            <input
              id="truck-name"
              type="text"
              maxLength={80}
              value={truckName}
              onChange={(e) => setTruckName(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-lg border border-[#D0D5DD] bg-white text-sm text-[#101828]"
            />
          </div>

          <div>
            <label htmlFor="anchor-date" className="block text-xs font-medium text-[#344054] mb-1.5">
              Pay period start (Thursday)
            </label>
            <input
              id="anchor-date"
              type="date"
              value={anchorDate}
              onChange={(e) => setAnchorDate(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-lg border border-[#D0D5DD] bg-white text-sm font-mono text-[#101828]"
            />
          </div>

          <button
            type="submit"
            className="min-h-[44px] px-5 rounded-lg bg-[#101828] hover:bg-[#1D2939] text-white text-sm font-semibold transition-colors whitespace-nowrap"
          >
            Save schedule
          </button>
        </form>

        {settingsErr && (
          <p role="alert" className="mt-2 text-xs font-medium text-[#B42318]">
            {settingsErr}
          </p>
        )}
        {settingsMsg && (
          <p role="status" className="mt-2 text-xs font-medium text-[#067647]">
            {settingsMsg}
          </p>
        )}
      </section>

      {/* Share Link, Install App & Offline Backup */}
      <section
        aria-labelledby="download-app-heading"
        className="pt-8 border-t border-[#E4E7EC]"
      >
        <div className="bg-white border border-[#E4E7EC] rounded-2xl p-6 space-y-5">
          <div>
            <h2
              id="download-app-heading"
              className="font-display text-base font-semibold text-[#101828]"
            >
              App link &amp; install
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-[#475467]">
              Send this link to your manager. When opened in Safari (iPhone/iPad) or Chrome (Android), tap <strong>Install</strong> or <strong>Add to Home Screen</strong> to download TruckClock directly as an offline app.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <label htmlFor="truckclock-app-link" className="sr-only">
              TruckClock app link
            </label>
            <input
              id="truckclock-app-link"
              type="text"
              readOnly
              value={appLink}
              onFocus={(e) => e.currentTarget.select()}
              className="flex-1 min-h-[46px] px-3.5 rounded-xl border border-[#D0D5DD] bg-[#F9FAFB] font-mono text-xs sm:text-sm text-[#101828]"
            />
            <button
              type="button"
              onClick={handleCopyLink}
              className="tap-scale min-h-[46px] px-4 rounded-xl bg-[#101828] hover:bg-[#1D2939] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
            >
              {copiedLink ? (
                <>
                  <Check className="w-4 h-4" aria-hidden="true" />
                  Copied link
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" aria-hidden="true" />
                  Copy link
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleShareLink}
              className="tap-scale-sm min-h-[46px] px-4 rounded-xl border border-[#D0D5DD] bg-white hover:bg-[#F9FAFB] text-sm font-semibold text-[#344054] inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
            >
              <Share2 className="w-4 h-4" aria-hidden="true" />
              Share
            </button>
          </div>

          {isPrivatePreview && (
            <p className="text-xs font-medium text-[#B54708]">
              Note: this is your private preview link (others will see a Google 403 error). Open the public URL from your Publish panel before copying it to send to your manager.
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <PWAInstallButton variant="full" />

            <button
              type="button"
              onClick={handleExportBackup}
              className="tap-scale-sm min-h-[48px] px-4 rounded-xl border border-[#D0D5DD] bg-white hover:bg-[#F9FAFB] text-sm font-medium text-[#344054] inline-flex items-center gap-2 whitespace-nowrap"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              Save data backup
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="tap-scale-sm min-h-[48px] px-4 rounded-xl border border-[#D0D5DD] bg-white hover:bg-[#F9FAFB] text-sm font-medium text-[#344054] inline-flex items-center gap-2 whitespace-nowrap"
            >
              <Upload className="w-4 h-4" aria-hidden="true" />
              Load backup
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportFile}
              className="sr-only"
              aria-label="Load TruckClock backup file"
            />
          </div>

          {backupErr && (
            <p role="alert" className="text-xs font-medium text-[#B42318]">
              {backupErr}
            </p>
          )}
          {backupMsg && (
            <p role="status" className="text-xs font-medium text-[#067647]">
              {backupMsg}
            </p>
          )}
        </div>
      </section>
    </div>
  );
}

