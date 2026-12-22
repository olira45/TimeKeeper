import { useCallback, useEffect, useMemo, useState } from 'react';
import { ClockStationView } from './components/ClockStationView';
import { CrewView } from './components/CrewView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ManagerSheetView } from './components/ManagerSheetView';
import { ShiftModal } from './components/ShiftModal';
import { SummaryView } from './components/SummaryView';
import { TopNav } from './components/TopNav';
import {
  generateId,
  loadLocalState,
  saveLocalState,
  type LocalState,
} from './lib/storage';
import {
  DEFAULT_PAY_PERIOD_ANCHOR,
  DEFAULT_TRUCK_NAME,
  type AppView,
  type ColorKey,
  type CrewMember,
  type ShiftRecord,
  type ShiftType,
  type WorkspaceConfig,
} from './types';
import {
  buildPayPeriodInfo,
  computeDurationMinutes,
  getPayPeriodStartKey,
  shiftPayPeriodStart,
  toDateKey,
} from './utils/timeUtils';

const CREW_COLOR_CYCLE: ColorKey[] = ['amber', 'teal', 'indigo', 'rose', 'slate', 'stone'];

function TruckClockApp() {
  const initialLocal = useMemo(() => loadLocalState(), []);

  const [activeView, setActiveView] = useState<AppView>('clock');
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [workspace, setWorkspace] = useState<WorkspaceConfig>(initialLocal.workspace);
  const [crew, setCrew] = useState<CrewMember[]>(initialLocal.crew);
  const [shifts, setShifts] = useState<ShiftRecord[]>(initialLocal.shifts);

  const [viewedPeriodStart, setViewedPeriodStart] = useState<string>(() =>
    getPayPeriodStartKey(initialLocal.workspace.payPeriodAnchor, toDateKey(new Date())),
  );

  const [shiftModalOpen, setShiftModalOpen] = useState(false);
  const [editingShift, setEditingShift] = useState<ShiftRecord | null>(null);
  const [modalDefaultMemberId, setModalDefaultMemberId] = useState<string>('');
  const [modalDefaultDateKey, setModalDefaultDateKey] = useState<string | null>(null);
  const [sheetPersonHandoff, setSheetPersonHandoff] = useState<string | null>(null);

  // Live 1-second tick for running shift stopwatches (UI state only)
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Persist every change immediately to this device's localStorage
  useEffect(() => {
    saveLocalState({ workspace, crew, shifts });
  }, [workspace, crew, shifts]);

  const currentPeriodStart = useMemo(
    () => getPayPeriodStartKey(workspace.payPeriodAnchor, toDateKey(new Date(nowMs))),
    [workspace.payPeriodAnchor, nowMs],
  );

  const viewedPeriod = useMemo(
    () => buildPayPeriodInfo(viewedPeriodStart, toDateKey(new Date(nowMs)), workspace.payPeriodAnchor),
    [viewedPeriodStart, nowMs, workspace.payPeriodAnchor],
  );

  const activeClockedInCount = useMemo(
    () => shifts.reduce((acc, s) => (s.status === 'active' ? acc + 1 : acc), 0),
    [shifts],
  );

  const handleClockIn = useCallback(
    (member: CrewMember, shiftType: ShiftType, notes: string) => {
      const clockInMs = Date.now();
      const payPeriodStart = getPayPeriodStartKey(
        workspace.payPeriodAnchor,
        toDateKey(new Date(clockInMs)),
      );
      const newShift: ShiftRecord = {
        id: generateId('shift'),
        ownerUid: 'local',
        memberId: member.id,
        memberName: member.name,
        shiftType,
        clockInMs,
        clockOutMs: 0,
        durationMinutes: 0,
        payPeriodStart,
        notes,
        status: 'active',
      };
      setShifts((prev) => [newShift, ...prev]);
      setViewedPeriodStart(payPeriodStart);
    },
    [workspace.payPeriodAnchor],
  );

  const handleClockOut = useCallback((shift: ShiftRecord, notes: string) => {
    const clockOutMs = Math.max(shift.clockInMs, Date.now());
    const durationMinutes = computeDurationMinutes(shift.clockInMs, clockOutMs);
    setShifts((prev) =>
      prev.map((s) =>
        s.id === shift.id
          ? { ...s, clockOutMs, durationMinutes, notes, status: 'completed' }
          : s,
      ),
    );
  }, []);

  const handleUpdateActiveShiftType = useCallback(
    (shift: ShiftRecord, shiftType: ShiftType) => {
      setShifts((prev) =>
        prev.map((s) => (s.id === shift.id ? { ...s, shiftType } : s)),
      );
    },
    [],
  );

  const handleSaveManualShift = useCallback(
    (payload: {
      id: string | null;
      memberId: string;
      shiftType: ShiftType;
      clockInMs: number;
      clockOutMs: number;
      durationMinutes: number;
      payPeriodStart: string;
      notes: string;
    }) => {
      const member = crew.find((m) => m.id === payload.memberId);
      const memberName = member?.name ?? 'Crew';

      if (payload.id) {
        setShifts((prev) =>
          prev.map((s) =>
            s.id === payload.id
              ? {
                  ...s,
                  memberName,
                  shiftType: payload.shiftType,
                  clockInMs: payload.clockInMs,
                  clockOutMs: payload.clockOutMs,
                  durationMinutes: payload.durationMinutes,
                  payPeriodStart: payload.payPeriodStart,
                  notes: payload.notes,
                  status: 'completed',
                }
              : s,
          ),
        );
      } else {
        const created: ShiftRecord = {
          id: generateId('shift'),
          ownerUid: 'local',
          memberId: payload.memberId,
          memberName,
          shiftType: payload.shiftType,
          clockInMs: payload.clockInMs,
          clockOutMs: payload.clockOutMs,
          durationMinutes: payload.durationMinutes,
          payPeriodStart: payload.payPeriodStart,
          notes: payload.notes,
          status: 'completed',
        };
        setShifts((prev) => [created, ...prev]);
      }
      setViewedPeriodStart(payload.payPeriodStart);
    },
    [crew],
  );

  const handleDeleteShift = useCallback((shift: ShiftRecord) => {
    setShifts((prev) => prev.filter((s) => s.id !== shift.id));
  }, []);

  const handleAddCrew = useCallback(
    (input: {
      name: string;
      phone: string;
      email: string;
      role: string;
      defaultShift: ShiftType;
      colorKey: ColorKey;
      hourlyRate: number;
    }) => {
      const member: CrewMember = {
        id: generateId('crew'),
        ownerUid: 'local',
        name: input.name,
        phone: input.phone,
        email: input.email,
        role: input.role,
        defaultShift: input.defaultShift,
        colorKey: input.colorKey,
        hourlyRate: input.hourlyRate,
        active: true,
      };
      setCrew((prev) => [...prev, member]);
    },
    [],
  );

  const handleRegisterAndClockIn = useCallback(
    (input: {
      name: string;
      phone: string;
      email: string;
      role: string;
      shiftType: ShiftType;
      notes: string;
    }): CrewMember => {
      const member: CrewMember = {
        id: generateId('crew'),
        ownerUid: 'local',
        name: input.name,
        phone: input.phone,
        email: input.email,
        role: input.role,
        defaultShift: input.shiftType,
        colorKey: CREW_COLOR_CYCLE[crew.length % CREW_COLOR_CYCLE.length],
        hourlyRate: 0,
        active: true,
      };

      const clockInMs = Date.now();
      const payPeriodStart = getPayPeriodStartKey(
        workspace.payPeriodAnchor,
        toDateKey(new Date(clockInMs)),
      );
      const shift: ShiftRecord = {
        id: generateId('shift'),
        ownerUid: 'local',
        memberId: member.id,
        memberName: member.name,
        shiftType: input.shiftType,
        clockInMs,
        clockOutMs: 0,
        durationMinutes: 0,
        payPeriodStart,
        notes: input.notes,
        status: 'active',
      };

      setCrew((prev) => [...prev, member]);
      setShifts((prev) => [shift, ...prev]);
      setViewedPeriodStart(payPeriodStart);
      return member;
    },
    [crew.length, workspace.payPeriodAnchor],
  );

  const handleUpdateCrew = useCallback(
    (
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
    ) => {
      setCrew((prev) =>
        prev.map((m) => (m.id === memberId ? { ...m, ...input } : m)),
      );
    },
    [],
  );

  const handleToggleArchive = useCallback((member: CrewMember) => {
    setCrew((prev) =>
      prev.map((m) => (m.id === member.id ? { ...m, active: !m.active } : m)),
    );
  }, []);

  const handleUpdateWorkspace = useCallback(
    (updates: { truckName: string; payPeriodAnchor: string }) => {
      const cleanName = updates.truckName.trim() || DEFAULT_TRUCK_NAME;
      const cleanAnchor = updates.payPeriodAnchor || DEFAULT_PAY_PERIOD_ANCHOR;
      setWorkspace((prev) => ({
        ...prev,
        truckName: cleanName,
        payPeriodAnchor: cleanAnchor,
      }));
      setViewedPeriodStart(getPayPeriodStartKey(cleanAnchor, toDateKey(new Date())));
    },
    [],
  );

  const handleImportBackup = useCallback((state: LocalState) => {
    setWorkspace(state.workspace);
    setCrew(state.crew);
    setShifts(state.shifts);
    setViewedPeriodStart(
      getPayPeriodStartKey(state.workspace.payPeriodAnchor, toDateKey(new Date())),
    );
  }, []);

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-[#101828] flex flex-col">
      <TopNav
        activeView={activeView}
        activeClockedInCount={activeClockedInCount}
        onSelectView={setActiveView}
      />

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 pt-5 sm:pt-7 pb-24 md:pb-12">
        <div key={activeView} className="animate-view-enter">
          {activeView === 'clock' && (
            <ClockStationView
              truckName={workspace.truckName}
              crew={crew}
              shifts={shifts}
              period={viewedPeriod}
              nowMs={nowMs}
              onRegisterAndClockIn={handleRegisterAndClockIn}
              onClockIn={handleClockIn}
              onClockOut={handleClockOut}
              onUpdateActiveShiftType={handleUpdateActiveShiftType}
              onAddHours={(memberId) => {
                setEditingShift(null);
                setModalDefaultMemberId(memberId);
                setModalDefaultDateKey(null);
                setShiftModalOpen(true);
              }}
              onEditShift={(shift) => {
                setEditingShift(shift);
                setModalDefaultDateKey(null);
                setShiftModalOpen(true);
              }}
              onPrevPeriod={() => setViewedPeriodStart((p) => shiftPayPeriodStart(p, -1))}
              onNextPeriod={() => setViewedPeriodStart((p) => shiftPayPeriodStart(p, 1))}
              onJumpCurrentPeriod={() => setViewedPeriodStart(currentPeriodStart)}
            />
          )}

          {activeView === 'sheet' && (
            <ManagerSheetView
              truckName={workspace.truckName}
              crew={crew}
              shifts={shifts}
              period={viewedPeriod}
              nowMs={nowMs}
              initialPersonId={sheetPersonHandoff}
              onConsumeInitialPerson={() => setSheetPersonHandoff(null)}
              onPrevPeriod={() => setViewedPeriodStart((p) => shiftPayPeriodStart(p, -1))}
              onNextPeriod={() => setViewedPeriodStart((p) => shiftPayPeriodStart(p, 1))}
              onJumpCurrentPeriod={() => setViewedPeriodStart(currentPeriodStart)}
              onQuickAddShiftForCell={(memberId, dateKey) => {
                setEditingShift(null);
                setModalDefaultMemberId(memberId);
                setModalDefaultDateKey(dateKey);
                setShiftModalOpen(true);
              }}
              onAddShift={(defaultMemberId) => {
                setEditingShift(null);
                setModalDefaultMemberId(defaultMemberId ?? '');
                setModalDefaultDateKey(null);
                setShiftModalOpen(true);
              }}
              onEditShift={(shift) => {
                setEditingShift(shift);
                setModalDefaultDateKey(null);
                setShiftModalOpen(true);
              }}
              onDeleteShift={handleDeleteShift}
            />
          )}

          {activeView === 'summary' && (
            <SummaryView
              truckName={workspace.truckName}
              crew={crew}
              shifts={shifts}
              period={viewedPeriod}
              onAddHours={() => {
                setEditingShift(null);
                setModalDefaultMemberId('');
                setModalDefaultDateKey(null);
                setShiftModalOpen(true);
              }}
              onInspectPerson={(memberId) => {
                setSheetPersonHandoff(memberId);
                setActiveView('sheet');
              }}
              onPrevPeriod={() => setViewedPeriodStart((p) => shiftPayPeriodStart(p, -1))}
              onNextPeriod={() => setViewedPeriodStart((p) => shiftPayPeriodStart(p, 1))}
              onJumpCurrentPeriod={() => setViewedPeriodStart(currentPeriodStart)}
            />
          )}

          {activeView === 'crew' && (
            <CrewView
              workspace={workspace}
              crew={crew}
              shifts={shifts}
              currentPeriodStart={currentPeriodStart}
              onAddCrew={handleAddCrew}
              onUpdateCrew={handleUpdateCrew}
              onToggleArchive={handleToggleArchive}
              onUpdateWorkspace={handleUpdateWorkspace}
              onImportBackup={handleImportBackup}
            />
          )}
        </div>
      </main>

      <ShiftModal
        open={shiftModalOpen}
        editingShift={editingShift}
        crew={crew}
        defaultMemberId={modalDefaultMemberId}
        defaultDateKey={modalDefaultDateKey}
        anchorDateKey={workspace.payPeriodAnchor}
        onClose={() => {
          setShiftModalOpen(false);
          setEditingShift(null);
          setModalDefaultDateKey(null);
        }}
        onSave={handleSaveManualShift}
        onDelete={handleDeleteShift}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <TruckClockApp />
    </ErrorBoundary>
  );
}
