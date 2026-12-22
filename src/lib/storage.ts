import {
  DEFAULT_PAY_PERIOD_ANCHOR,
  DEFAULT_TRUCK_NAME,
  type CrewMember,
  type ShiftRecord,
  type WorkspaceConfig,
} from '../types';

// Local-only device storage key (zero network / zero online dependencies)
const LOCAL_STORAGE_KEY = 'truckclock_local_v2';

export interface LocalState {
  workspace: WorkspaceConfig;
  crew: CrewMember[];
  shifts: ShiftRecord[];
}

export function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`;
}

export function loadLocalState(): LocalState {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocalState>;
      if (
        parsed.workspace &&
        Array.isArray(parsed.crew) &&
        Array.isArray(parsed.shifts)
      ) {
        return {
          workspace: {
            ownerUid: 'local',
            truckName:
              typeof parsed.workspace.truckName === 'string' && parsed.workspace.truckName.trim()
                ? parsed.workspace.truckName
                : DEFAULT_TRUCK_NAME,
            payPeriodAnchor:
              typeof parsed.workspace.payPeriodAnchor === 'string' &&
              /^\d{4}-\d{2}-\d{2}$/.test(parsed.workspace.payPeriodAnchor)
                ? parsed.workspace.payPeriodAnchor
                : DEFAULT_PAY_PERIOD_ANCHOR,
          },
          crew: parsed.crew.map((member) => ({
            ...member,
            ownerUid: 'local',
            phone: typeof member.phone === 'string' ? member.phone : '',
            email: typeof member.email === 'string' ? member.email : '',
          })),
          shifts: parsed.shifts.map((shift) => ({
            ...shift,
            ownerUid: 'local',
          })),
        };
      }
    }
  } catch {
    // Return empty clean state if storage cannot be parsed
  }

  return {
    workspace: {
      ownerUid: 'local',
      truckName: DEFAULT_TRUCK_NAME,
      payPeriodAnchor: DEFAULT_PAY_PERIOD_ANCHOR,
    },
    crew: [],
    shifts: [],
  };
}

export function saveLocalState(state: LocalState): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota issues quietly
  }
}

export function parseBackupState(raw: string): LocalState | null {
  try {
    const parsed = JSON.parse(raw) as Partial<LocalState>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !parsed.workspace ||
      !Array.isArray(parsed.crew) ||
      !Array.isArray(parsed.shifts)
    ) {
      return null;
    }

    const truckName =
      typeof parsed.workspace.truckName === 'string' && parsed.workspace.truckName.trim()
        ? parsed.workspace.truckName.trim().slice(0, 80)
        : DEFAULT_TRUCK_NAME;
    const payPeriodAnchor =
      typeof parsed.workspace.payPeriodAnchor === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(parsed.workspace.payPeriodAnchor)
        ? parsed.workspace.payPeriodAnchor
        : DEFAULT_PAY_PERIOD_ANCHOR;

    const crew: CrewMember[] = parsed.crew
      .filter((m): m is CrewMember => Boolean(m && typeof m.id === 'string' && typeof m.name === 'string'))
      .map((member) => ({
        ...member,
        ownerUid: 'local',
        phone: typeof member.phone === 'string' ? member.phone : '',
        email: typeof member.email === 'string' ? member.email : '',
        role: typeof member.role === 'string' ? member.role : '',
        hourlyRate: typeof member.hourlyRate === 'number' && Number.isFinite(member.hourlyRate) ? member.hourlyRate : 0,
        active: typeof member.active === 'boolean' ? member.active : true,
      }));

    const shifts: ShiftRecord[] = parsed.shifts
      .filter(
        (s): s is ShiftRecord =>
          Boolean(
            s &&
              typeof s.id === 'string' &&
              typeof s.memberId === 'string' &&
              typeof s.clockInMs === 'number' &&
              Number.isFinite(s.clockInMs),
          ),
      )
      .map((shift) => ({
        ...shift,
        ownerUid: 'local',
        notes: typeof shift.notes === 'string' ? shift.notes : '',
        clockOutMs: typeof shift.clockOutMs === 'number' && Number.isFinite(shift.clockOutMs) ? shift.clockOutMs : 0,
        durationMinutes:
          typeof shift.durationMinutes === 'number' && Number.isFinite(shift.durationMinutes)
            ? shift.durationMinutes
            : 0,
      }));

    return {
      workspace: {
        ownerUid: 'local',
        truckName,
        payPeriodAnchor,
      },
      crew,
      shifts,
    };
  } catch {
    return null;
  }
}

