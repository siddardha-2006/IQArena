import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Coins,
  History,
  Pause,
  Play,
  Sparkles,
  Square,
  Trophy,
  Users,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  SOCKET_EVENTS,
  STAGES,
  STAGE_CONFIG,
  type AnswerRevealedDTO,
  type HandlerAttemptDTO,
  type HandlerRoomDTO,
  type LifelineType,
  type Stage,
} from '@cdc/shared';
import { AppShell } from '../../layouts/AppShell';
import { apiFetch, resolveImageUrl, resolveMediaUrl } from '../../lib/api';
import { cn, formatCredits } from '../../lib/cn';
import { connectSocket } from '../../lib/socket';
import { useGameStore } from '../../stores/gameStore';
import { Badge, Button, Panel } from '../../components/ui/Primitives';
import { CountdownTimer } from '../../components/ui/CountdownTimer';
import {
  LifelineAlertPill,
  type LiveLifelineAlert,
} from '../../components/ui/LifelineAlertPill';
import { VictoryCheerOverlay } from '../../components/ui/VictoryCheerOverlay';
import { WrongEarthquakeOverlay } from '../../components/ui/WrongEarthquakeOverlay';
import { LeaderboardTable } from '../leaderboard/LeaderboardTable';

type HandlerView = 'arena' | 'leaderboard' | 'submissions';

interface CardReaction {
  teamId: string;
  outcome: 'CORRECT' | 'WRONG';
  style: 0 | 1 | 2;
  label: string;
  key: string;
}

interface HandlerAnswerCard {
  teamId: string;
  attemptId: string;
  outcome: AnswerRevealedDTO['outcome'];
  submittedAnswer?: string;
  correctOption?: string;
  correctAnswer: string;
}

function TeamAnswerPopover({
  card,
  align,
  onDismiss,
}: {
  card: HandlerAnswerCard | null;
  align: 'left' | 'center' | 'right';
  onDismiss: () => void;
}) {
  const accentClass =
    card?.outcome === 'ANSWERED_CORRECT'
      ? 'border-t-emerald-500 border-emerald-200/90 bg-emerald-50/95'
      : card?.outcome === 'SKIPPED'
        ? 'border-t-amber-500 border-amber-200/90 bg-amber-50/95'
        : 'border-t-rose-500 border-rose-200/90 bg-rose-50/95';
  const statusText =
    card?.outcome === 'ANSWERED_CORRECT'
      ? 'Right'
      : card?.outcome === 'SKIPPED'
        ? 'Skipped'
        : card?.outcome === 'EXPIRED'
          ? 'Time Up'
          : 'Wrong';
  const statusColor =
    card?.outcome === 'ANSWERED_CORRECT'
      ? 'text-emerald-800'
      : card?.outcome === 'SKIPPED'
        ? 'text-amber-900'
        : 'text-rose-800';
  const answerHeading = card
    ? card.correctOption
      ? `Correct Answer : ${card.correctOption} : ${card.correctAnswer}`
      : `Correct Answer : ${card.correctAnswer}`
    : '';

  return (
    <AnimatePresence>
      {card && (
        <motion.div
          key={card.attemptId}
          initial={{ opacity: 0, y: -6, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -4, scale: 0.97 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          data-quake-ignore
          className={cn(
            'absolute top-full z-40 mt-2 w-[232px] max-w-[85vw] rounded-xl border border-t-[3px] px-3 py-2 text-left shadow-[0_14px_30px_-10px_rgba(15,23,42,0.32)] backdrop-blur-md',
            accentClass,
            align === 'left'
              ? 'left-0'
              : align === 'right'
                ? 'right-0'
                : 'left-1/2 -translate-x-1/2',
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <span className={cn('text-[10px] font-extrabold uppercase tracking-wider', statusColor)}>
              {statusText}
            </span>
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss answer"
              className="rounded-md p-0.5 text-slate-500 transition hover:bg-white/70 hover:text-slate-900"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
          {card.submittedAnswer && (
            <p className="mt-1 break-words text-[11px] font-semibold leading-snug text-slate-700">
              Submitted: <span className="font-bold text-slate-900">{card.submittedAnswer}</span>
            </p>
          )}
          <p className="mt-1 break-words text-xs font-extrabold leading-snug text-slate-900">
            {answerHeading}
          </p>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

const WIN_LABELS = ['CORRECT'];
const LOSE_LABELS = ['WRONG'];

type TeamSlot =
  | {
      slotNumber: number;
      empty: false;
      team: HandlerRoomDTO['teams'][number];
      activeAttempt: HandlerAttemptDTO | null;
      isSelected: boolean;
      reaction: CardReaction | null;
    }
  | {
      slotNumber: number;
      empty: true;
    };

function ArenaTeamCard({
  slot,
  clockOffsetMs,
  isPaused,
  canSelect,
  onSelect,
}: {
  slot: TeamSlot;
  clockOffsetMs: number;
  isPaused: boolean;
  canSelect: boolean;
  onSelect: (teamId: string) => void;
}) {
  // Compact, mathematically identical dimensions for all 12 cards (empty, normal, selected, and live)
  const fixedBoxClass =
    'h-[106px] w-full rounded-xl border-2 px-3 py-2 box-border text-left overflow-visible';

  if (slot.empty) {
    return (
      <div
        className={cn(
          fixedBoxClass,
          'flex flex-col items-center justify-center border-dashed border-white/75 bg-white/30 text-center backdrop-blur-[4px] shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]',
        )}
      >
        <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-slate-600">
          Seat {String(slot.slotNumber).padStart(2, '0')}
        </span>
        <span className="mt-0.5 text-xs font-semibold text-slate-600">Open Slot</span>
      </div>
    );
  }

  const { team, activeAttempt, isSelected, reaction } = slot;
  const isAnswering = Boolean(activeAttempt);
  const isGlowing = isAnswering || isSelected;
  const hasBg = Boolean(team.backgroundImageUrl);
  const useLightText = isGlowing || hasBg;
  const reactionClass =
    !isGlowing && reaction
      ? reaction.outcome === 'CORRECT'
        ? `anim-win-${reaction.style}`
        : `anim-lose-${reaction.style}`
      : '';

  return (
    <button
      key={reaction ? `${team.id}-${reaction.key}` : team.id}
      type="button"
      disabled={!canSelect && !isSelected}
      onClick={() => onSelect(team.id)}
      title={
        isAnswering
          ? `${team.name} is currently answering`
          : isSelected
            ? `Click to clear ${team.name}'s turn`
            : canSelect
              ? `Click to give ${team.name} the next turn`
              : 'Wait for the current question to finish'
      }
      className={cn(
        fixedBoxClass,
        'relative flex flex-col justify-between transform-gpu will-change-transform transition-[transform,box-shadow,border-color,background-color] duration-150 ease-out focus:outline-none focus:ring-2 focus:ring-blue-500',
        reactionClass,
        isAnswering
          ? 'z-20 scale-[1.05] cursor-default border-blue-900 bg-[#1D4ED8] shadow-[0_12px_28px_-4px_rgba(29,78,216,0.55)] ring-4 ring-blue-300/80'
          : isSelected
            ? 'z-20 scale-[1.05] cursor-pointer border-orange-900 bg-[#EA580C] shadow-[0_12px_28px_-4px_rgba(234,88,12,0.55)] ring-4 ring-orange-300/80'
            : reaction?.outcome === 'CORRECT'
              ? 'z-20 cursor-pointer border-emerald-600 bg-emerald-50 shadow-[0_10px_24px_-4px_rgba(5,150,105,0.45)] ring-2 ring-emerald-300'
              : reaction?.outcome === 'WRONG'
                ? 'z-20 cursor-pointer border-rose-600 bg-rose-50 shadow-[0_10px_24px_-4px_rgba(225,29,72,0.4)] ring-2 ring-rose-300'
                : canSelect
                  ? hasBg
                    ? 'cursor-pointer border-slate-700 bg-slate-900 shadow-card hover:border-blue-500'
                    : 'cursor-pointer border-slate-300 border-t-slate-900 border-t-[3px] bg-white shadow-card hover:border-blue-600 hover:border-t-blue-600 hover:bg-blue-50/40'
                  : hasBg
                    ? 'cursor-not-allowed border-slate-700 bg-slate-900 shadow-none'
                    : 'cursor-not-allowed border-slate-300 bg-slate-50 shadow-none',
      )}
    >
      {/* Clipped background image + contrast scrim inside the rounded card */}
      {hasBg && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden rounded-[10px]"
        >
          <span
            className="absolute inset-0 bg-cover bg-center"
            style={{ backgroundImage: `url("${team.backgroundImageUrl}")` }}
          />
          <span
            className={cn(
              'absolute inset-0',
              isAnswering
                ? 'bg-gradient-to-br from-blue-900/75 via-blue-800/60 to-slate-950/80'
                : isSelected
                  ? 'bg-gradient-to-br from-orange-800/75 via-orange-700/60 to-slate-950/80'
                  : reaction?.outcome === 'CORRECT'
                    ? 'bg-gradient-to-br from-emerald-900/75 via-emerald-800/60 to-slate-950/80'
                    : reaction?.outcome === 'WRONG'
                      ? 'bg-gradient-to-br from-rose-900/75 via-rose-800/60 to-slate-950/80'
                      : 'bg-gradient-to-br from-slate-950/75 via-slate-900/50 to-slate-950/80',
            )}
          />
        </span>
      )}

      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute -inset-0.5 rounded-xl border-2 border-white/75 transition-opacity duration-150',
          isGlowing ? 'opacity-100 animate-pulse' : 'opacity-0',
        )}
      />

      {/* Random small post-answer floating reaction pill */}
      {!isGlowing && reaction && (
        <span
          className={cn(
            'pointer-events-none absolute -top-3 left-1/2 z-30 whitespace-nowrap rounded-full border border-white px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider shadow-lg anim-badge-float',
            reaction.outcome === 'CORRECT'
              ? 'bg-emerald-600 text-white'
              : 'bg-rose-600 text-white',
          )}
        >
          {reaction.outcome === 'CORRECT' ? '★ ' : '✕ '}
          {reaction.label}
        </span>
      )}

      {/* ROW 1: Status dot + label on left, pill/seat number on right */}
      <div className="relative z-10 flex w-full items-center justify-between gap-1">
        <span className="inline-flex items-center gap-1.5">
          <span
            className={cn(
              'h-2 w-2 shrink-0 rounded-full',
              useLightText
                ? team.isOnline || isGlowing
                  ? 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.9)]'
                  : 'bg-slate-400'
                : team.isOnline
                  ? 'bg-emerald-500'
                  : 'bg-slate-400',
            )}
          />
          <span
            className={cn(
              'font-mono text-[9px] font-bold uppercase tracking-wider',
              useLightText
                ? 'text-white/95 drop-shadow-[0_1px_1px_rgba(0,0,0,0.65)]'
                : team.isOnline
                  ? 'text-emerald-700'
                  : 'text-slate-500',
            )}
          >
            {isAnswering ? 'Answering' : isSelected ? 'Selected' : team.isOnline ? 'Online' : 'Offline'}
          </span>
        </span>

        {isAnswering ? (
          <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-white px-1.5 py-0.5 font-mono text-[9px] font-extrabold uppercase text-[#1D4ED8] shadow-sm">
            <Zap className="h-2.5 w-2.5" /> Live
          </span>
        ) : isSelected ? (
          <span className="inline-flex shrink-0 items-center rounded bg-white px-1.5 py-0.5 font-mono text-[9px] font-extrabold uppercase text-[#C2410C] shadow-sm">
            Turn
          </span>
        ) : (
          <span
            className={cn(
              'shrink-0 font-mono text-[10px] font-bold',
              useLightText ? 'text-white/90 drop-shadow-[0_1px_1px_rgba(0,0,0,0.65)]' : 'text-slate-500',
            )}
          >
            #{String(slot.slotNumber).padStart(2, '0')}
          </span>
        )}
      </div>

      {/* ROW 2: Optional team logo + FULL-WIDTH big bold team name */}
      <div className="relative z-10 flex w-full min-w-0 items-center gap-2 my-0.5">
        {team.logoUrl && (
          <img
            src={team.logoUrl}
            alt={`${team.name} logo`}
            className="h-7 w-7 shrink-0 rounded-lg border border-white/50 bg-slate-900/40 object-cover shadow-sm"
          />
        )}
        <span
          className={cn(
            'block w-full min-w-0 truncate font-display text-[17px] font-extrabold leading-snug tracking-tight',
            useLightText
              ? 'text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]'
              : reaction?.outcome === 'CORRECT'
                ? 'text-emerald-950'
                : reaction?.outcome === 'WRONG'
                  ? 'text-rose-950'
                  : 'text-[#0F172A]',
          )}
        >
          {team.name}
        </span>
      </div>

      {/* ROW 3: Crisp tabular wallet balance + action/timer */}
      <div className="relative z-10 flex w-full items-center justify-between gap-1">
        <span
          className={cn(
            'font-mono text-[13px] font-extrabold leading-none',
            useLightText
              ? 'text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]'
              : 'text-[#1D4ED8]',
          )}
        >
          {formatCredits(team.balance)}
        </span>

        {isAnswering && activeAttempt ? (
          <div className="shrink-0 scale-90 origin-right">
            <CountdownTimer
              compact
              deadlineAt={activeAttempt.deadlineAt}
              durationSeconds={activeAttempt.durationSeconds}
              clockOffsetMs={clockOffsetMs}
              isPaused={isPaused}
            />
          </div>
        ) : isSelected ? (
          <span className="shrink-0 font-mono text-[10px] font-bold text-white underline underline-offset-2 drop-shadow-[0_1px_2px_rgba(0,0,0,0.7)]">
            Pick Q →
          </span>
        ) : (
          <span
            className={cn(
              'shrink-0 font-mono text-[10px] font-bold',
              useLightText
                ? 'text-white/95 drop-shadow-[0_1px_2px_rgba(0,0,0,0.75)]'
                : canSelect
                  ? 'text-slate-700'
                  : 'text-slate-500',
            )}
          >
            {canSelect ? 'Select →' : team.username}
          </span>
        )}
      </div>
    </button>
  );
}

export function HandlerDashboard() {
  const {
    handlerState,
    clockOffsetMs,
    setConnected,
    setHandlerState,
    pushToast,
  } = useGameStore();
  const [view, setView] = useState<HandlerView>('arena');
  const [busy, setBusy] = useState(false);
  const [cheerEvent, setCheerEvent] = useState<{
    key: string;
    teamName: string;
    netGain: number;
  } | null>(null);
  const [wrongEvent, setWrongEvent] = useState<{
    key: string;
    teamName: string;
    loss: number;
  } | null>(null);
  const [cardReaction, setCardReaction] = useState<CardReaction | null>(null);
  const [answerCard, setAnswerCard] = useState<HandlerAnswerCard | null>(null);
  const [lifelineAlert, setLifelineAlert] = useState<LiveLifelineAlert | null>(null);
  const revealTimersRef = useRef<number[]>([]);
  const selectSeqRef = useRef(0);
  const inFlightClicksRef = useRef(0);
  const latestTurnVersionRef = useRef(0);
  const optimisticTeamIdRef = useRef<string | null>(null);

  const applyHandlerState = useCallback(
    (incoming: HandlerRoomDTO) => {
      if (!incoming.session) {
        setHandlerState(incoming);
        return;
      }

      const incomingVer = incoming.session.turnVersion ?? 0;
      const keepLocalSelection =
        incoming.activeAttempts.length === 0 &&
        (inFlightClicksRef.current > 0 || incomingVer < latestTurnVersionRef.current);

      if (keepLocalSelection) {
        // NEVER overwrite selectedTeamId with an in-flight or older-version snapshot (fixes A -> B -> A flicker!)
        setHandlerState({
          ...incoming,
          session: {
            ...incoming.session,
            selectedTeamId: optimisticTeamIdRef.current,
          },
        });
        return;
      }

      latestTurnVersionRef.current = Math.max(latestTurnVersionRef.current, incomingVer);
      optimisticTeamIdRef.current = incoming.session.selectedTeamId ?? null;
      setHandlerState(incoming);
    },
    [setHandlerState],
  );

  const loadRoom = useCallback(async (silent = false) => {
    try {
      const data = await apiFetch<HandlerRoomDTO>('/handler/room');
      applyHandlerState(data);
    } catch (err) {
      if (!silent) pushToast('danger', (err as Error).message);
    }
  }, [applyHandlerState, pushToast]);

  // 5-second background sync alongside real-time Socket.IO events (keeps Handler reactive instantaneously)
  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.hidden || busy) return;
      loadRoom(true);
    }, 5000);
    return () => window.clearInterval(id);
  }, [loadRoom, busy]);

  useEffect(() => {
    loadRoom();
    const socket = connectSocket();
    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);
    const onRoomState = (state: HandlerRoomDTO) => applyHandlerState(state);
    const triggerCardReaction = (teamId: string, outcome: 'CORRECT' | 'WRONG', key: string, delayMs: number) => {
      const style = Math.floor(Math.random() * 3) as 0 | 1 | 2;
      const pool = outcome === 'CORRECT' ? WIN_LABELS : LOSE_LABELS;
      const label = pool[Math.floor(Math.random() * pool.length)];

      window.setTimeout(() => {
        setCardReaction({ teamId, outcome, style, label, key });
        window.setTimeout(() => {
          setCardReaction((prev) => (prev?.key === key ? null : prev));
        }, 2800);
      }, delayMs);
    };

    const onAnswerRevealed = (payload: AnswerRevealedDTO) => {
      if (!payload.attemptId || !payload.teamId || !payload.correctAnswer) return;
      const reducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const delayMs =
        payload.outcome === 'ANSWERED_CORRECT'
          ? 3650
          : payload.outcome === 'SKIPPED'
            ? 0
            : reducedMotion
              ? 2450
              : 4250;

      const showTimer = window.setTimeout(() => {
        setAnswerCard({
          teamId: payload.teamId,
          attemptId: payload.attemptId,
          outcome: payload.outcome,
          submittedAnswer: payload.submittedAnswer,
          correctOption: payload.correctOption,
          correctAnswer: payload.correctAnswer,
        });
        const hideTimer = window.setTimeout(() => {
          setAnswerCard((prev) => (prev?.attemptId === payload.attemptId ? null : prev));
        }, 9000);
        revealTimersRef.current.push(hideTimer);
      }, delayMs);
      revealTimersRef.current.push(showTimer);
    };

    const onLifelineUpdated = (payload: {
      teamId?: string;
      teamName?: string;
      attemptId?: string;
      type?: LifelineType;
      extraTimeSeconds?: number;
    }) => {
      if (!payload.teamId || !payload.attemptId || !payload.type) return;
      const currentTeams = useGameStore.getState().handlerState?.teams ?? [];
      const teamName =
        payload.teamName ||
        currentTeams.find((t) => t.id === payload.teamId)?.name ||
        'Active team';
      const alertKey = `${payload.attemptId}-${payload.type}`;
      setLifelineAlert({
        key: alertKey,
        attemptId: payload.attemptId,
        teamId: payload.teamId,
        teamName,
        type: payload.type,
        extraTimeSeconds: payload.extraTimeSeconds,
      });

      // Keep 50-50 / Extra Time visible until the question ends; auto-clear Skip after 4.5s
      if (payload.type === 'SKIP') {
        const timer = window.setTimeout(() => {
          setLifelineAlert((prev) => (prev?.key === alertKey ? null : prev));
        }, 4500);
        revealTimersRef.current.push(timer);
      }
    };

    const onAnswerEvaluated = (payload: {
      teamId?: string;
      attemptId?: string;
      outcome?: string;
      netChange?: number;
    }) => {
      if (!payload.attemptId || !payload.teamId) return;

      if (payload.outcome === 'ANSWERED_CORRECT') {
        const currentTeams = useGameStore.getState().handlerState?.teams ?? [];
        const winner = currentTeams.find((t) => t.id === payload.teamId);
        setCheerEvent({
          key: payload.attemptId,
          teamName: winner?.name ?? 'Team',
          netGain: payload.netChange ?? 0,
        });
        // Play small random victory animation on the team card right after the big cheer overlay ends
        triggerCardReaction(payload.teamId, 'CORRECT', payload.attemptId, 3650);
      } else if (payload.outcome === 'ANSWERED_WRONG' || payload.outcome === 'EXPIRED') {
        const currentTeams = useGameStore.getState().handlerState?.teams ?? [];
        const team = currentTeams.find((t) => t.id === payload.teamId);
        setWrongEvent({
          key: payload.attemptId,
          teamName: team?.name ?? 'Team',
          loss: Math.abs(payload.netChange ?? 0),
        });
        // Play small random wrong animation on the team card right after the earthquake reassembles
        triggerCardReaction(payload.teamId, 'WRONG', payload.attemptId, 4250);
      }
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on(SOCKET_EVENTS.ROOM_STATE, onRoomState);
    socket.on(SOCKET_EVENTS.ANSWER_EVALUATED, onAnswerEvaluated);
    socket.on(SOCKET_EVENTS.ANSWER_REVEALED, onAnswerRevealed);
    socket.on(SOCKET_EVENTS.LIFELINE_UPDATED, onLifelineUpdated);
    if (socket.connected) setConnected(true);

    return () => {
      revealTimersRef.current.forEach((id) => window.clearTimeout(id));
      revealTimersRef.current = [];
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off(SOCKET_EVENTS.ROOM_STATE, onRoomState);
      socket.off(SOCKET_EVENTS.ANSWER_EVALUATED, onAnswerEvaluated);
      socket.off(SOCKET_EVENTS.ANSWER_REVEALED, onAnswerRevealed);
      socket.off(SOCKET_EVENTS.LIFELINE_UPDATED, onLifelineUpdated);
    };
  }, [loadRoom, setConnected, applyHandlerState]);

  const sendControl = async (
    action: 'START' | 'PAUSE' | 'RESUME' | 'END' | 'SET_STAGE',
    stage?: Stage,
  ) => {
    setBusy(true);
    try {
      await apiFetch('/handler/session/control', {
        method: 'POST',
        body: JSON.stringify({ action, stage }),
      });
      pushToast('success', `Session action: ${action}${stage ? ` → ${stage}` : ''}`);
      await loadRoom();
    } catch (err) {
      pushToast('danger', (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const evaluateManual = async (attemptId: string, isCorrect: boolean) => {
    setBusy(true);
    try {
      await apiFetch(`/handler/attempts/${attemptId}/evaluate`, {
        method: 'POST',
        body: JSON.stringify({ isCorrect }),
      });
      pushToast('success', isCorrect ? 'Marked Correct — payout settled' : 'Marked Wrong');
      await loadRoom();
    } catch (err) {
      pushToast('danger', (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleSelectTeam = async (teamId: string | null) => {
    const current = useGameStore.getState().handlerState;
    if (!current?.session) {
      pushToast('warning', 'Start or prepare the room session first.');
      return;
    }
    if (current.activeAttempts.length > 0) {
      pushToast('warning', 'Wait for the current team to finish their question.');
      return;
    }

    const prevSelectedTeamId = current.session.selectedTeamId ?? null;
    const nextTeamId = teamId && prevSelectedTeamId === teamId ? null : teamId;
    const seq = ++selectSeqRef.current;

    // 1. Instant optimistic UI update locked until ALL in-flight clicks settle
    inFlightClicksRef.current += 1;
    optimisticTeamIdRef.current = nextTeamId;
    setHandlerState({
      ...current,
      session: {
        ...current.session,
        selectedTeamId: nextTeamId,
      },
    });

    try {
      // 2. Persist on server (FIFO-queued per room, returns monotonic turnVersion)
      const res = await apiFetch<{ turnVersion?: number }>('/handler/turn/select-team', {
        method: 'POST',
        body: JSON.stringify({ teamId: nextTeamId }),
      });
      if (typeof res.turnVersion === 'number' && res.turnVersion > latestTurnVersionRef.current) {
        latestTurnVersionRef.current = res.turnVersion;
      }
    } catch (err) {
      // Roll back cleanly only if this is still the latest selection click
      if (seq === selectSeqRef.current) {
        optimisticTeamIdRef.current = prevSelectedTeamId;
        const latest = useGameStore.getState().handlerState;
        if (latest?.session) {
          setHandlerState({
            ...latest,
            session: {
              ...latest.session,
              selectedTeamId: prevSelectedTeamId,
            },
          });
        }
        pushToast('danger', (err as Error).message);
      }
    } finally {
      inFlightClicksRef.current = Math.max(0, inFlightClicksRef.current - 1);
    }
  };

  // Exactly 12 mathematically equal-sized cards forming a 4x4 perimeter around a 2x2 center stage:
  // Top: 4, Left: 2, Right: 2, Bottom: 4 => 12 cards, EVERY card identical width & height!
  const { topSlots, leftSlots, rightSlots, bottomSlots, overflowCount } = useMemo(() => {
    const teams = handlerState?.teams ?? [];
    const selectedTeamId = handlerState?.session?.selectedTeamId ?? null;
    const activeByTeam = new Map(
      (handlerState?.activeAttempts ?? []).map((a) => [a.teamId, a]),
    );

    // Keep every team card in its FIXED seat — never reorder when selected or active!
    const stableTeams = [...teams].sort((a, b) =>
      (a.username || a.name).localeCompare(b.username || b.name),
    );
    const ordered = stableTeams.slice(0, 12);

    const slots: TeamSlot[] = Array.from({ length: 12 }, (_, idx) => {
      const team = ordered[idx];
      if (!team) return { slotNumber: idx + 1, empty: true };
      return {
        slotNumber: idx + 1,
        empty: false,
        team,
        activeAttempt: activeByTeam.get(team.id) ?? null,
        isSelected: team.id === selectedTeamId,
        reaction: cardReaction && cardReaction.teamId === team.id ? cardReaction : null,
      };
    });

    return {
      topSlots: slots.slice(0, 4),
      leftSlots: slots.slice(4, 6),
      rightSlots: slots.slice(6, 8),
      bottomSlots: slots.slice(8, 12),
      overflowCount: Math.max(0, teams.length - 12),
    };
  }, [handlerState, cardReaction]);

  if (!handlerState) {
    return (
      <AppShell title="Event Handler">
        <div className="py-24 text-center text-sm text-arena-muted">Loading room console...</div>
      </AppShell>
    );
  }

  const {
    room,
    session,
    stageQuestionStats,
    teams,
    activeAttempts,
    pendingReviews,
    recentAttempts,
    leaderboard,
  } = handlerState;
  const onlineCount = teams.filter((t) => t.isOnline).length;
  const currentAttempt = activeAttempts[0] ?? null;
  const activeLifelineAlert =
    lifelineAlert &&
    ((currentAttempt && lifelineAlert.attemptId === currentAttempt.id) ||
      lifelineAlert.type === 'SKIP')
      ? lifelineAlert
      : null;
  const selectedTeam =
    !currentAttempt && session?.selectedTeamId
      ? teams.find((t) => t.id === session.selectedTeamId) ?? null
      : null;
  const canSelectTeam =
    !busy && Boolean(session) && session?.status !== 'COMPLETED' && !currentAttempt;

  return (
    <AppShell
      title={`${room.name} — Live Stage`}
      subtitle={`Room Code: ${room.code} • ${onlineCount}/${teams.length} Teams Online`}
      stage={session?.currentStage}
      background={view === 'leaderboard' ? 'leaderboard' : 'default'}
      headerRight={
        <div className="flex flex-wrap items-center gap-2">
          {session && (
            <select
              aria-label="Select difficulty stage"
              value={session.currentStage}
              disabled={busy}
              onChange={(e) => sendControl('SET_STAGE', e.target.value as Stage)}
              style={{ backgroundColor: 'var(--stage-primary)' }}
              className="cursor-pointer rounded-full border border-white/40 px-3.5 py-1.5 text-xs font-bold text-[#FFFFFF] shadow-[0_6px_16px_-6px_rgba(15,23,42,0.45),inset_0_1px_0_rgba(255,255,255,0.35)] backdrop-blur-md outline-none transition-colors duration-300 focus:ring-2 focus:ring-slate-900/25 disabled:opacity-50"
            >
              {STAGES.map((stage) => (
                <option key={stage} value={stage} className="bg-white text-slate-900 font-semibold">
                  S{STAGE_CONFIG[stage].order} — {STAGE_CONFIG[stage].label}
                </option>
              ))}
            </select>
          )}
          <Button
            size="sm"
            variant={view === 'leaderboard' ? 'primary' : 'secondary'}
            onClick={() => setView('leaderboard')}
          >
            <Trophy className="h-3.5 w-3.5" />
            Leaderboard
          </Button>
          <Button
            size="sm"
            variant={view === 'submissions' ? 'primary' : 'secondary'}
            onClick={() => setView('submissions')}
          >
            <History className="h-3.5 w-3.5" />
            Recent Submissions
          </Button>
          {pendingReviews.length > 0 && (
            <Badge tone="warning">
              <ClipboardCheck className="h-3.5 w-3.5" />
              {pendingReviews.length} Review
            </Badge>
          )}
          <Badge
            tone={
              session?.status === 'RUNNING'
                ? 'success'
                : session?.status === 'PAUSED'
                  ? 'warning'
                  : session?.status === 'COMPLETED'
                    ? 'purple'
                    : 'neutral'
            }
          >
            {session?.status ?? 'UNPREPARED'}
          </Badge>
          {session && stageQuestionStats && (
            <Badge
              tone={
                stageQuestionStats.remaining === 0
                  ? 'danger'
                  : stageQuestionStats.remaining <= 5
                    ? 'warning'
                    : 'primary'
              }
              className="font-mono"
            >
              {stageQuestionStats.remaining}/{stageQuestionStats.total} Q Left
            </Badge>
          )}
        </div>
      }
    >
      {/* DEDICATED LEADERBOARD PAGE */}
      {view === 'leaderboard' && (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button variant="secondary" size="sm" onClick={() => setView('arena')}>
              <ArrowLeft className="h-4 w-4" /> Back to Live Arena
            </Button>
            <div className="flex-1 text-center sm:pr-32">
              <h2 className="font-display text-2xl font-extrabold tracking-tight text-slate-900 drop-shadow-[0_2px_0_rgba(255,253,249,0.9)]">
                Top 10 Leaderboard
              </h2>
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-700">
                All Rooms • Coins ↓ • Lifelines ↑ • Wrong ↑
              </p>
            </div>
          </div>
          <LeaderboardTable entries={leaderboard} showRoom />
        </div>
      )}

      {/* DEDICATED RECENT SUBMISSIONS PAGE */}
      {view === 'submissions' && (
        <div className="space-y-4">
          <Button variant="ghost" size="sm" onClick={() => setView('arena')}>
            <ArrowLeft className="h-4 w-4" /> Back to Live Arena
          </Button>
          <Panel
            title="Recent Submissions"
            subtitle={`${room.name} (${room.code}) • Latest ${recentAttempts.length} attempts`}
          >
            {recentAttempts.length === 0 ? (
              <div className="rounded-xl border border-dashed border-arena-border py-12 text-center text-sm text-arena-muted">
                No submissions yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-white/65 text-xs font-bold uppercase tracking-[0.12em] text-slate-700">
                      <th className="py-3 pr-3">Team</th>
                      <th className="py-3 pr-3">Stage</th>
                      <th className="py-3 pr-3">Stake</th>
                      <th className="py-3 pr-3">Submitted Answer</th>
                      <th className="py-3 pr-3">Correct Answer</th>
                      <th className="py-3 pr-3">Status</th>
                      <th className="py-3 text-right">Net Change</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/50">
                    {recentAttempts.map((a) => (
                      <tr key={a.id} className="transition-colors hover:bg-white/40">
                        <td className="py-3 pr-3 font-bold text-arena-text">{a.teamName}</td>
                        <td className="py-3 pr-3 text-xs text-arena-muted">
                          {STAGE_CONFIG[a.stage].label}
                        </td>
                        <td className="py-3 pr-3 font-mono text-arena-accent">
                          {formatCredits(a.purchaseAmount)}
                        </td>
                        <td className="py-3 pr-3 max-w-[180px] truncate text-xs text-slate-700">
                          {a.submittedAnswer || '—'}
                        </td>
                        <td className="py-3 pr-3 max-w-[200px] truncate text-xs font-bold text-emerald-800">
                          {a.correctAnswer
                            ? a.correctOption
                              ? `${a.correctOption} : ${a.correctAnswer}`
                              : a.correctAnswer
                            : '—'}
                        </td>
                        <td className="py-3 pr-3">
                          <Badge
                            tone={
                              a.status === 'ANSWERED_CORRECT'
                                ? 'success'
                                : a.status === 'SKIPPED'
                                  ? 'warning'
                                  : a.status === 'ACTIVE'
                                    ? 'accent'
                                    : a.status === 'PENDING_REVIEW'
                                      ? 'purple'
                                      : 'danger'
                            }
                          >
                            {a.status.replace('ANSWERED_', '')}
                          </Badge>
                        </td>
                        <td
                          className={cn(
                            'py-3 text-right font-mono font-bold',
                            (a.netChange ?? 0) > 0
                              ? 'text-emerald-600'
                              : (a.netChange ?? 0) < 0
                                ? 'text-rose-600'
                                : 'text-arena-muted',
                          )}
                        >
                          {a.status === 'ACTIVE' || a.status === 'PENDING_REVIEW'
                            ? '—'
                            : `${(a.netChange ?? 0) > 0 ? '+' : ''}${formatCredits(a.netChange ?? 0)}`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      )}

      {/* LIVE ARENA VIEW (ONLY 12 EQUAL CARDS + CENTER STAGE) */}
      {view === 'arena' && (
        <div className="space-y-6 pb-20">
          <section className="space-y-3">
            {/* Compact 12-card perimeter ring around a LARGE center stage */}
            {/* TOP SIDE — 4 identical compact cards centered above the stage */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
              <div className="hidden lg:block" aria-hidden="true" />
              <div className="col-span-2 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:col-span-4">
                {topSlots.map((slot) => {
                  const card =
                    !slot.empty && !slot.activeAttempt && answerCard?.teamId === slot.team.id
                      ? answerCard
                      : null;
                  return (
                    <div
                      key={`top-${slot.slotNumber}`}
                      data-quake-piece
                      className={cn('relative', card && 'z-40')}
                    >
                      <ArenaTeamCard
                        slot={slot}
                        clockOffsetMs={clockOffsetMs}
                        isPaused={Boolean(session?.isPaused)}
                        canSelect={canSelectTeam}
                        onSelect={handleSelectTeam}
                      />
                      <TeamAnswerPopover
                        card={card}
                        align="center"
                        onDismiss={() => setAnswerCard(null)}
                      />
                    </div>
                  );
                })}
              </div>
              <div className="hidden lg:block" aria-hidden="true" />
            </div>

            {/* MIDDLE ROW — LEFT (2 compact) | HUGE CENTER STAGE (4 cols wide) | RIGHT (2 compact) */}
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-6 lg:items-stretch">
              {/* LEFT SIDE — 2 compact cards */}
              <div className="grid grid-cols-2 gap-3 lg:col-span-1 lg:grid-cols-1 lg:content-around">
                {leftSlots.map((slot) => {
                  const card =
                    !slot.empty && !slot.activeAttempt && answerCard?.teamId === slot.team.id
                      ? answerCard
                      : null;
                  return (
                    <div
                      key={`left-${slot.slotNumber}`}
                      data-quake-piece
                      className={cn('relative', card && 'z-40')}
                    >
                      <ArenaTeamCard
                        slot={slot}
                        clockOffsetMs={clockOffsetMs}
                        isPaused={Boolean(session?.isPaused)}
                        canSelect={canSelectTeam}
                        onSelect={handleSelectTeam}
                      />
                      <TeamAnswerPopover
                        card={card}
                        align="left"
                        onDismiss={() => setAnswerCard(null)}
                      />
                    </div>
                  );
                })}
              </div>

              {/* HUGE CENTER ARENA STAGE — Open Floating Canvas */}
              <div className="lg:col-span-4 flex">
                <div className="flex w-full min-h-[420px] flex-col justify-between p-4 sm:p-7">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <Badge tone="accent" className="px-3 py-1 text-xs">
                          {session ? STAGE_CONFIG[session.currentStage].label : 'NO SESSION'}
                        </Badge>
                        <Badge tone="neutral" className="px-3 py-1 text-xs">
                          <Users className="h-3.5 w-3.5" /> {onlineCount}/{teams.length} Online
                        </Badge>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {(!session || session.status === 'READY' || session.status === 'COMPLETED') && (
                          <Button
                            size="sm"
                            variant="success"
                            disabled={busy}
                            onClick={() => sendControl('START')}
                          >
                            <Play className="h-3.5 w-3.5" />{' '}
                            {session?.status === 'COMPLETED' ? 'Reopen Game' : 'Start Game'}
                          </Button>
                        )}
                        {session?.status === 'RUNNING' && (
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={busy || !room.allowHandlerPause}
                            onClick={() => sendControl('PAUSE')}
                          >
                            <Pause className="h-3.5 w-3.5" /> Pause
                          </Button>
                        )}
                        {session?.status === 'PAUSED' && (
                          <Button
                            size="sm"
                            variant="accent"
                            disabled={busy || !room.allowHandlerPause}
                            onClick={() => sendControl('RESUME')}
                          >
                            <Play className="h-3.5 w-3.5" /> Resume
                          </Button>
                        )}
                        {session && session.status !== 'COMPLETED' && (
                          <Button
                            size="sm"
                            variant="danger"
                            disabled={busy}
                            onClick={() => {
                              if (
                                window.confirm(
                                  'End this room game now? Teams will be blocked from buying questions until reopened.',
                                )
                              ) {
                                sendControl('END');
                              }
                            }}
                          >
                            <Square className="h-3.5 w-3.5" /> End Game
                          </Button>
                        )}
                      </div>
                    </div>

                    {currentAttempt ? (
                      <div className="mt-6 space-y-5">
                        <div className="flex flex-wrap items-center justify-between gap-4">
                          <div className="min-w-0">
                            <p className="text-xs font-bold uppercase tracking-widest text-arena-primary">
                              Active Turn
                            </p>
                            <h2 className="truncate font-display text-3xl sm:text-4xl font-bold text-arena-text">
                              {currentAttempt.teamName}
                            </h2>
                          </div>
                          <CountdownTimer
                            deadlineAt={currentAttempt.deadlineAt}
                            durationSeconds={currentAttempt.durationSeconds}
                            clockOffsetMs={clockOffsetMs}
                            isPaused={session?.isPaused}
                          />
                        </div>

                        <div className="space-y-5 pt-1">
                          <p className="font-display text-xl sm:text-2xl font-extrabold leading-snug text-[#0F172A] drop-shadow-[0_1px_0_rgba(255,255,255,0.85)]">
                            {currentAttempt.questionText}
                          </p>

                          {currentAttempt.imageUrl && (
                            <img
                              src={resolveImageUrl(currentAttempt.imageUrl)}
                              alt="Question visual"
                              referrerPolicy="no-referrer"
                              className="max-h-56 rounded-2xl border border-white/80 object-contain shadow-lg"
                            />
                          )}

                          {currentAttempt.audioUrl && (
                            <div className="liquid-glass-pill max-w-lg rounded-2xl p-2.5">
                              <audio
                                controls
                                preload="metadata"
                                src={resolveMediaUrl(currentAttempt.audioUrl)}
                                className="w-full"
                              />
                            </div>
                          )}

                          {currentAttempt.options.length > 0 && (
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                              {currentAttempt.options.map((opt, idx) => {
                                const letter = String.fromCharCode(65 + idx);
                                const isRemoved = currentAttempt.removedOptions.includes(opt);
                                return (
                                  <div
                                    key={opt}
                                    className={cn(
                                      'flex items-center gap-3 rounded-2xl border px-4 py-3 text-sm backdrop-blur-md',
                                      isRemoved
                                        ? 'border-slate-300/60 bg-white/40 text-slate-500 line-through'
                                        : 'border-white/90 bg-white/85 text-slate-900 shadow-[0_10px_28px_-12px_rgba(15,23,42,0.18)]',
                                    )}
                                  >
                                    <span
                                      className={cn(
                                        'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold',
                                        isRemoved
                                          ? 'bg-slate-200/80 text-slate-500'
                                          : 'bg-slate-900 text-white',
                                      )}
                                    >
                                      {letter}
                                    </span>
                                    <span className="font-bold">{opt}</span>
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <Badge tone="primary" className="px-3 py-1 text-xs">
                              <Coins className="h-3.5 w-3.5" /> Stake{' '}
                              {formatCredits(currentAttempt.purchaseAmount)}
                            </Badge>
                            <Badge tone="success" className="px-3 py-1 text-xs">
                              <Sparkles className="h-3.5 w-3.5" /> Win Return{' '}
                              {formatCredits(currentAttempt.potentialReturn)}
                            </Badge>
                          </div>

                          <LifelineAlertPill alert={activeLifelineAlert} />
                        </div>
                      </div>
                    ) : selectedTeam ? (
                      <div className="my-10 flex flex-col items-center justify-center px-6 py-12 text-center">
                        <Badge tone="accent" className="px-3.5 py-1 text-xs uppercase shadow-sm">
                          Turn Assigned
                        </Badge>
                        <h2 className="mt-4 font-display text-3xl sm:text-4xl font-extrabold text-[#0F172A] drop-shadow-[0_1px_0_rgba(255,255,255,0.85)]">
                          {selectedTeam.name}
                        </h2>
                        <p className="mt-2 max-w-md text-sm font-medium text-slate-700">
                          Waiting for <strong className="text-slate-900">{selectedTeam.name}</strong> to choose and buy 1
                          question. Their screen is now unlocked.
                        </p>
                        <Button
                          variant="secondary"
                          size="sm"
                          className="mt-5"
                          disabled={busy}
                          onClick={() => handleSelectTeam(null)}
                        >
                          Clear Turn
                        </Button>
                      </div>
                    ) : (
                      <div className="my-10 flex flex-col items-center justify-center px-6 py-14 text-center">
                        <div className="rounded-2xl bg-white/85 backdrop-blur-sm p-3.5 text-slate-900 shadow-md border border-white/90">
                          <Zap className="h-8 w-8" />
                        </div>
                        <h2 className="mt-4 font-display text-2xl sm:text-3xl font-extrabold text-[#0F172A] drop-shadow-[0_1px_0_rgba(255,255,255,0.85)]">
                          {session?.status === 'RUNNING'
                            ? 'Click a Team Card to Give the Turn'
                            : session?.status === 'PAUSED'
                              ? 'Session Paused'
                              : session?.status === 'COMPLETED'
                                ? 'Game Completed'
                                : 'Ready to Launch'}
                        </h2>
                        <p className="mt-2 max-w-md text-sm text-arena-muted">
                          {session?.status === 'RUNNING'
                            ? 'Only the team you select can buy one question. Once they answer, skip, or expire, you can pick the next team.'
                            : 'Use the room controls above to start the game or switch stages.'}
                        </p>
                        {activeLifelineAlert && (
                          <div className="mt-5">
                            <LifelineAlertPill alert={activeLifelineAlert} />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* RIGHT SIDE — 2 compact cards */}
              <div className="grid grid-cols-2 gap-3 lg:col-span-1 lg:grid-cols-1 lg:content-around">
                {rightSlots.map((slot) => {
                  const card =
                    !slot.empty && !slot.activeAttempt && answerCard?.teamId === slot.team.id
                      ? answerCard
                      : null;
                  return (
                    <div
                      key={`right-${slot.slotNumber}`}
                      data-quake-piece
                      className={cn('relative', card && 'z-40')}
                    >
                      <ArenaTeamCard
                        slot={slot}
                        clockOffsetMs={clockOffsetMs}
                        isPaused={Boolean(session?.isPaused)}
                        canSelect={canSelectTeam}
                        onSelect={handleSelectTeam}
                      />
                      <TeamAnswerPopover
                        card={card}
                        align="right"
                        onDismiss={() => setAnswerCard(null)}
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            {/* BOTTOM SIDE — 4 identical compact cards centered below the stage */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
              <div className="hidden lg:block" aria-hidden="true" />
              <div className="col-span-2 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:col-span-4">
                {bottomSlots.map((slot) => {
                  const card =
                    !slot.empty && !slot.activeAttempt && answerCard?.teamId === slot.team.id
                      ? answerCard
                      : null;
                  return (
                    <div
                      key={`bottom-${slot.slotNumber}`}
                      data-quake-piece
                      className={cn('relative', card && 'z-40')}
                    >
                      <ArenaTeamCard
                        slot={slot}
                        clockOffsetMs={clockOffsetMs}
                        isPaused={Boolean(session?.isPaused)}
                        canSelect={canSelectTeam}
                        onSelect={handleSelectTeam}
                      />
                      <TeamAnswerPopover
                        card={card}
                        align="center"
                        onDismiss={() => setAnswerCard(null)}
                      />
                    </div>
                  );
                })}
              </div>
              <div className="hidden lg:block" aria-hidden="true" />
            </div>

            {overflowCount > 0 && (
              <p className="text-center text-xs text-arena-muted">
                Showing the active team and first 12 seats around the stage ({overflowCount} more
                teams are in the Leaderboard page).
              </p>
            )}
          </section>

          {/* Manual Descriptive Review Queue (shown only when a descriptive answer awaits grading) */}
          {pendingReviews.length > 0 && (
            <Panel
              title="Manual Descriptive Review Queue"
              subtitle="Evaluate submitted short/descriptive answers to settle wallets"
              className="border-amber-300"
            >
              <div className="space-y-3">
                {pendingReviews.map((att) => (
                  <div
                    key={att.id}
                    className="flex flex-col gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 lg:flex-row lg:items-center lg:justify-between"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <Badge tone="warning">{att.teamName}</Badge>
                        <Badge tone="neutral">{att.stage}</Badge>
                        <span className="font-mono text-xs font-semibold text-arena-muted">
                          Stake: {formatCredits(att.purchaseAmount)}
                        </span>
                      </div>
                      <p className="text-sm font-bold text-arena-text">{att.questionText}</p>
                      <p className="text-xs text-arena-muted">
                        Team Answer:{' '}
                        <span className="font-mono font-bold text-amber-800">
                          {att.submittedAnswer}
                        </span>
                      </p>
                    </div>
                    <div className="flex gap-2 shrink-0">
                      <Button
                        variant="success"
                        size="sm"
                        disabled={busy}
                        onClick={() => evaluateManual(att.id, true)}
                      >
                        <CheckCircle2 className="h-4 w-4" /> Approve
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        disabled={busy}
                        onClick={() => evaluateManual(att.id, false)}
                      >
                        <XCircle className="h-4 w-4" /> Reject
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </Panel>
          )}
        </div>
      )}
      {/* Non-blocking random victory cheer animation on handler broadcast screen */}
      <VictoryCheerOverlay
        triggerKey={cheerEvent?.key ?? null}
        netGain={cheerEvent?.netGain ?? 0}
        subtitle={cheerEvent?.teamName ?? null}
      />
      {/* Non-blocking whole-page earthquake animation on wrong/expired answers */}
      <WrongEarthquakeOverlay
        triggerKey={wrongEvent?.key ?? null}
        loss={wrongEvent?.loss ?? 0}
        subtitle={wrongEvent?.teamName ?? null}
      />
    </AppShell>
  );
}
