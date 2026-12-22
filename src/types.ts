export type ShiftType = 'morning' | 'night';

export type ShiftStatus = 'active' | 'completed';

export type ColorKey = 'amber' | 'slate' | 'teal' | 'rose' | 'indigo' | 'stone';

export type AppView = 'clock' | 'sheet' | 'summary' | 'crew';

export const DEFAULT_PAY_PERIOD_ANCHOR = '2026-12-17';
export const DEFAULT_TRUCK_NAME = 'Main Truck';

export const VALIDATION_LIMITS = {
  idPattern: /^[a-zA-Z0-9_-]+$/,
  datePattern: /^\d{4}-\d{2}-\d{2}$/,
  idMaxLength: 128,
  truckNameMaxLength: 80,
  memberNameMaxLength: 60,
  memberPhoneMaxLength: 30,
  memberEmailMaxLength: 120,
  memberRoleMaxLength: 40,
  shiftNotesMaxLength: 200,
  maxHourlyRate: 500,
  maxShiftMinutes: 1440,
  maxShiftMs: 86400000,
} as const;

export interface WorkspaceConfig {
  ownerUid: string;
  truckName: string;
  payPeriodAnchor: string; // YYYY-MM-DD (Thursday)
}

export interface CrewMember {
  id: string;
  ownerUid: string;
  name: string;
  phone: string;
  email: string;
  role: string;
  defaultShift: ShiftType;
  colorKey: ColorKey;
  hourlyRate: number;
  active: boolean;
}

export interface ShiftRecord {
  id: string;
  ownerUid: string;
  memberId: string;
  memberName: string;
  shiftType: ShiftType;
  clockInMs: number;
  clockOutMs: number; // 0 when active
  durationMinutes: number; // 0 when active
  payPeriodStart: string; // YYYY-MM-DD (Thursday start)
  notes: string;
  status: ShiftStatus;
}

export interface PayPeriodInfo {
  startKey: string; // e.g. '2026-12-17' (Thursday)
  endKey: string; // e.g. '2026-12-31' (following biweekly Thursday turn-in)
  lastWorkDayKey: string; // e.g. '2026-12-30' (Wednesday before turn-in)
  week1StartKey: string; // '2026-12-17'
  week1EndKey: string; // '2026-12-23'
  week2StartKey: string; // '2026-12-24'
  week2EndKey: string; // '2026-12-30'
  label: string; // 'Dec 17 – Dec 31, 2026'
  shortLabel: string; // 'Dec 17 – Dec 31'
  week1Label: string; // 'Dec 17 – Dec 23'
  week2Label: string; // 'Dec 24 – Dec 30'
  turnInLabel: string; // 'Thu, Dec 31'
  isCurrent: boolean;
}

export interface CrewPeriodSummary {
  member: CrewMember;
  shiftCount: number;
  week1Minutes: number;
  week2Minutes: number;
  morningMinutes: number;
  nightMinutes: number;
  totalMinutes: number;
  estimatedPay: number | null;
  hasActiveShift: boolean;
}
