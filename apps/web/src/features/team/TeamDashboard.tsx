import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CheckCircle2,
  Coins,
  FastForward,
  History,
  Lock,
  Percent,
  ShieldAlert,
  Sparkles,
  Timer,
  Trophy,
  Wallet,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  SOCKET_EVENTS,
  STAGE_CONFIG,
  calculateCorrectPayout,
  type ActiveAttemptDTO,
  type AnswerRevealedDTO,
  type LeaderboardEntryDTO,
  type LifelineType,
  type RoomActiveTurnDTO,
  type TeamQuestionCardDTO,
  type TeamStateDTO,
  type TransactionDTO,
} from '@cdc/shared';
import { AppShell } from '../../layouts/AppShell';
import { apiFetch, resolveImageUrl, resolveMediaUrl } from '../../lib/api';
import { cn, formatCredits, makeIdempotencyKey } from '../../lib/cn';
import { connectSocket } from '../../lib/socket';
import { useAuthStore } from '../../stores/authStore';
import { useGameStore } from '../../stores/gameStore';
import { Badge, Button, Panel } from '../../components/ui/Primitives';
import { CountdownTimer } from '../../components/ui/CountdownTimer';
import { GiftBoxTile } from '../../components/ui/GiftBoxTile';
import { IqArenaLogo } from '../../components/ui/IqArenaLogo';
import {
  LifelineAlertPill,
  type LiveLifelineAlert,
} from '../../components/ui/LifelineAlertPill';
import { VictoryCheerOverlay } from '../../components/ui/VictoryCheerOverlay';
import { WrongEarthquakeOverlay } from '../../components/ui/WrongEarthquakeOverlay';
import { LeaderboardTable } from '../leaderboard/LeaderboardTable';

type TeamTab = 'arena' | 'wallet';

interface TeamAnswerNotice {
  attemptId: string;
  teamName: string;
  isSelf: boolean;
  outcome: AnswerRevealedDTO['outcome'];
  correctOption?: string;
  correctAnswer: string;
}

function StageLifelinesBar({
  stageLabel,
  stageOrder,
  usedLifelines,
  stageUsed,
  answerNotice,
  onDismissAnswer,
}: {
  stageLabel: string;
  stageOrder: number;
  usedLifelines: readonly string[];
  stageUsed: boolean;
  answerNotice: TeamAnswerNotice | null;
  onDismissAnswer: () => void;
}) {
  const items = [
    {
      id: 'FIFTY_FIFTY',
      label: '50-50',
      hint: '−50% profit',
      icon: Percent,
      iconClass: 'text-arena-purple',
      iconBg: 'bg-violet-100/90',
    },
    {
      id: 'EXTRA_TIME',
      label: 'Extra Time',
      hint: '0–100s',
      icon: Timer,
      iconClass: 'text-arena-accent',
      iconBg: 'bg-orange-100/90',
    },
    {
      id: 'SKIP',
      label: 'Skip',
      hint: 'Full refund',
      icon: FastForward,
      iconClass: 'text-rose-600',
      iconBg: 'bg-rose-100/90',
    },
  ] as const;

  const remainingTotal = Math.max(0, items.length - usedLifelines.length);
  const availableThisStage = stageUsed ? 0 : remainingTotal > 0 ? 1 : 0;

  return (
    <div className="flex flex-col gap-3 lg:sticky lg:top-24 lg:w-[216px] lg:shrink-0">
      <aside
        aria-label="Lifelines for current stage"
        className="glass-panel rounded-2xl p-3"
      >
        <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-white/60 pb-2 lg:flex-col lg:items-start lg:gap-1">
          <div className="flex w-full items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-slate-800">
              Lifelines
            </span>
            <span className="rounded-full border border-white/80 bg-white/70 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-700">
              S{stageOrder} {stageLabel}
            </span>
          </div>
          <span
            className={cn(
              'text-[10px] font-bold',
              remainingTotal === 0
                ? 'text-rose-700'
                : stageUsed
                  ? 'text-amber-800'
                  : 'text-emerald-700',
            )}
          >
            {remainingTotal === 0
              ? 'All used'
              : stageUsed
                ? `Used this stage • ${remainingTotal} left`
                : `${availableThisStage} for stage • ${remainingTotal} left`}
          </span>
        </div>

        <ul className="grid grid-cols-3 gap-2 lg:grid-cols-1">
          {items.map((item) => {
            const isUsed = usedLifelines.includes(item.id);
            const isStageLocked = !isUsed && stageUsed;
            const Icon = item.icon;
            return (
              <li
                key={item.id}
                className={cn(
                  'flex items-center gap-2 rounded-xl border px-2.5 py-2 transition-colors',
                  isUsed
                    ? 'border-slate-300/60 bg-white/30 opacity-60'
                    : isStageLocked
                      ? 'border-white/60 bg-white/40 opacity-75'
                      : 'border-white/90 bg-white/80 shadow-sm',
                )}
              >
                <span
                  className={cn(
                    'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg',
                    isUsed ? 'bg-slate-200/80 text-slate-500' : item.iconBg,
                  )}
                >
                  <Icon className={cn('h-3.5 w-3.5', isUsed ? 'text-slate-500' : item.iconClass)} />
                </span>
                <div className="min-w-0 flex-1">
                  <p
                    className={cn(
                      'truncate text-xs font-extrabold leading-tight',
                      isUsed
                        ? 'text-slate-500 line-through decoration-2 decoration-rose-500/80'
                        : 'text-slate-900',
                    )}
                  >
                    {item.label}
                  </p>
                  <p className="truncate text-[10px] font-semibold leading-tight text-slate-600">
                    {isUsed ? 'Used' : isStageLocked ? 'Next stage' : item.hint}
                  </p>
                </div>
                {!isUsed && !isStageLocked && (
                  <span
                    title="Available in this stage"
                    className="hidden h-2 w-2 shrink-0 rounded-full bg-emerald-500 lg:block"
                  />
                )}
              </li>
            );
          })}
        </ul>
      </aside>

      {/* Post-animation Answer Result Card right below Lifelines */}
      <AnimatePresence>
        {answerNotice && (() => {
          const isCorrect = answerNotice.outcome === 'ANSWERED_CORRECT';
          const isSkipped = answerNotice.outcome === 'SKIPPED';
          const isExpired = answerNotice.outcome === 'EXPIRED';
          const verdictText = isCorrect
            ? answerNotice.isSelf
              ? 'You submitted Right'
              : `${answerNotice.teamName} — Right`
            : isSkipped
              ? answerNotice.isSelf
                ? 'You skipped'
                : `${answerNotice.teamName} — Skipped`
              : isExpired
                ? answerNotice.isSelf
                  ? 'Your time ran out'
                  : `${answerNotice.teamName} — Time Up`
                : answerNotice.isSelf
                  ? 'You submitted Wrong'
                  : `${answerNotice.teamName} — Wrong`;
          const answerHeading = answerNotice.correctOption
            ? `Correct Answer : ${answerNotice.correctOption} : ${answerNotice.correctAnswer}`
            : `Correct Answer : ${answerNotice.correctAnswer}`;

          return (
            <motion.div
              key={answerNotice.attemptId}
              initial={{ opacity: 0, y: -8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.96 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              data-quake-ignore
              role="status"
              aria-live="polite"
              className={cn(
                'rounded-2xl border border-t-[3px] p-3 shadow-[0_14px_28px_-12px_rgba(15,23,42,0.28)] backdrop-blur-md',
                isCorrect
                  ? 'border-emerald-200/90 border-t-emerald-500 bg-emerald-50/95'
                  : isSkipped
                    ? 'border-amber-200/90 border-t-amber-500 bg-amber-50/95'
                    : 'border-rose-200/90 border-t-rose-500 bg-rose-50/95',
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  {isCorrect ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  ) : (
                    <XCircle
                      className={cn(
                        'h-4 w-4 shrink-0',
                        isSkipped ? 'text-amber-600' : 'text-rose-600',
                      )}
                    />
                  )}
                  <span
                    className={cn(
                      'break-words text-[11px] font-extrabold leading-tight',
                      isCorrect
                        ? 'text-emerald-900'
                        : isSkipped
                          ? 'text-amber-900'
                          : 'text-rose-900',
                    )}
                  >
                    {verdictText}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onDismissAnswer}
                  aria-label="Dismiss correct answer"
                  className="rounded-md p-0.5 text-slate-500 transition hover:bg-white/70 hover:text-slate-900"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="mt-2 border-t border-slate-900/10 pt-2 break-words text-xs font-extrabold leading-snug text-slate-900">
                {answerHeading}
              </p>
            </motion.div>
          );
        })()}
      </AnimatePresence>
    </div>
  );
}

export function TeamDashboard() {
  const user = useAuthStore((s) => s.user);
  const {
    teamState,
    clockOffsetMs,
    supersededMessage,
    setConnected,
    setTeamState,
    setLastResult,
    setSupersededMessage,
    pushToast,
    syncServerTime,
  } = useGameStore();

  const [tab, setTab] = useState<TeamTab>('arena');
  const [selectedCard, setSelectedCard] = useState<TeamQuestionCardDTO | null>(null);
  const [stakeAmount, setStakeAmount] = useState<number>(100);
  const [answerDraft, setAnswerDraft] = useState('');
  const [extraTimeOpen, setExtraTimeOpen] = useState(false);
  const [extraSeconds, setExtraSeconds] = useState(20);
  const [busy, setBusy] = useState(false);
  const [transactions, setTransactions] = useState<TransactionDTO[]>([]);
  const [finalLeaderboard, setFinalLeaderboard] = useState<LeaderboardEntryDTO[]>([]);
  const [myFinalRank, setMyFinalRank] = useState<LeaderboardEntryDTO | null>(null);
  const [loadingLeaderboard, setLoadingLeaderboard] = useState(false);
  const [cheerEvent, setCheerEvent] = useState<{
    key: string;
    netGain: number;
    subtitle?: string | null;
  } | null>(null);
  const [wrongEvent, setWrongEvent] = useState<{
    key: string;
    loss: number;
    subtitle?: string | null;
  } | null>(null);
  const [answerNotice, setAnswerNotice] = useState<TeamAnswerNotice | null>(null);
  const [lifelineAlert, setLifelineAlert] = useState<LiveLifelineAlert | null>(null);
  const noticeTimersRef = useRef<number[]>([]);

  const loadState = useCallback(async (silent = false) => {
    try {
      const state = await apiFetch<TeamStateDTO>('/team/state');
      setTeamState(state);
    } catch (err) {
      if (!silent) pushToast('danger', (err as Error).message);
    }
  }, [setTeamState, pushToast]);

  const loadTransactions = useCallback(async () => {
    try {
      const res = await apiFetch<{ transactions: TransactionDTO[] }>('/team/transactions');
      setTransactions(res.transactions);
    } catch {
      // non-fatal
    }
  }, []);

  const loadFinalLeaderboard = useCallback(async (silent = false) => {
    if (!silent) setLoadingLeaderboard(true);
    try {
      const res = await apiFetch<{
        leaderboard: LeaderboardEntryDTO[];
        myEntry: LeaderboardEntryDTO | null;
      }>('/team/leaderboard?scope=global');
      setFinalLeaderboard(res.leaderboard);
      setMyFinalRank(res.myEntry);
    } catch {
      // non-fatal
    } finally {
      if (!silent) setLoadingLeaderboard(false);
    }
  }, []);

  useEffect(() => {
    loadState();

    const socket = connectSocket();
    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);
    const onRecovered = (state: TeamStateDTO) => {
      setTeamState(state);
    };
    const onWallet = () => {
      loadState();
      if (tab === 'wallet') loadTransactions();
    };
    const onGameStatus = (payload: { status: string; serverTime?: string }) => {
      syncServerTime(payload.serverTime);
      // Optimistically flip session status so the team jumps out of the Waiting Room immediately!
      const current = useGameStore.getState().teamState;
      if (current?.session && payload.status) {
        setTeamState({
          ...current,
          session: {
            ...current.session,
            status: payload.status as TeamStateDTO['session'] extends null ? never : NonNullable<TeamStateDTO['session']>['status'],
            isPaused: payload.status === 'PAUSED',
          },
        });
      }
      pushToast('info', `Room status: ${payload.status}`);
      if (payload.status === 'COMPLETED') {
        setSelectedCard(null);
        setTab('arena');
        void loadFinalLeaderboard();
      }
      loadState();
    };
    const onStageChange = (payload: { stage: string; serverTime?: string }) => {
      syncServerTime(payload.serverTime);
      pushToast('info', `Stage changed to ${payload.stage.replace('_', ' ')}`);
      setLastResult(null);
      loadState();
    };
    const onEvaluated = (payload: { attempt: ActiveAttemptDTO; outcome?: string; serverTime?: string }) => {
      syncServerTime(payload.serverTime);
      if (payload.attempt && payload.attempt.status !== 'PENDING_REVIEW') {
        setLastResult(payload.attempt);
        if (payload.attempt.status === 'ANSWERED_CORRECT') {
          setCheerEvent({
            key: payload.attempt.id,
            netGain: payload.attempt.result?.netChange ?? payload.attempt.potentialProfit,
          });
        } else if (
          payload.attempt.status === 'ANSWERED_WRONG' ||
          payload.attempt.status === 'EXPIRED'
        ) {
          setWrongEvent({
            key: payload.attempt.id,
            loss: Math.abs(
              payload.attempt.result?.netChange ?? payload.attempt.purchaseAmount,
            ),
          });
        }
      }
      loadState();
    };
    const onAnswerRevealed = (payload: AnswerRevealedDTO) => {
      if (!payload.attemptId || !payload.correctAnswer) return;
      const isSelf = Boolean(user?.teamId && payload.teamId === user.teamId);

      // Play the celebration / earthquake animation for other teams in the room too
      if (!isSelf) {
        if (payload.outcome === 'ANSWERED_CORRECT') {
          setCheerEvent({
            key: payload.attemptId,
            netGain: payload.netChange ?? 0,
            subtitle: payload.teamName,
          });
        } else if (payload.outcome === 'ANSWERED_WRONG' || payload.outcome === 'EXPIRED') {
          setWrongEvent({
            key: payload.attemptId,
            loss: Math.abs(payload.netChange ?? 0),
            subtitle: payload.teamName,
          });
        }
        loadState(true);
      }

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
        setAnswerNotice({
          attemptId: payload.attemptId,
          teamName: payload.teamName,
          isSelf,
          outcome: payload.outcome,
          correctOption: payload.correctOption,
          correctAnswer: payload.correctAnswer,
        });
        const hideTimer = window.setTimeout(() => {
          setAnswerNotice((prev) => (prev?.attemptId === payload.attemptId ? null : prev));
        }, 9000);
        noticeTimersRef.current.push(hideTimer);
      }, delayMs);
      noticeTimersRef.current.push(showTimer);
    };
    const onLifeline = (payload: {
      teamId?: string;
      teamName?: string;
      attemptId?: string;
      type?: LifelineType;
      extraTimeSeconds?: number;
    }) => {
      // Only show the intimation banner for OTHER teams' lifelines (answering team sees its own UI update)
      if (
        payload.teamId &&
        payload.attemptId &&
        payload.type &&
        payload.teamId !== user?.teamId
      ) {
        const current = useGameStore.getState().teamState;
        const teamName =
          payload.teamName ||
          current?.roomActiveAttempt?.teamName ||
          current?.roomActiveTurn?.teamName ||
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

        if (payload.type === 'SKIP') {
          const timer = window.setTimeout(() => {
            setLifelineAlert((prev) => (prev?.key === alertKey ? null : prev));
          }, 4500);
          noticeTimersRef.current.push(timer);
        }
      }
      loadState();
    };
    const onRoomTurn = (payload: { activeTurn: RoomActiveTurnDTO | null; serverTime?: string }) => {
      syncServerTime(payload.serverTime);
      const current = useGameStore.getState().teamState;
      if (current) {
        setTeamState({ ...current, roomActiveTurn: payload.activeTurn });
      }
      // Refresh full state when a question is bought (reveal to all teams) or finishes (lock box & show result color)
      if (!payload.activeTurn || payload.activeTurn.phase === 'ANSWERING') {
        loadState();
      }
    };
    const onLeaderboardUpdated = () => {
      if (useGameStore.getState().teamState?.session?.status === 'COMPLETED') {
        void loadFinalLeaderboard(true);
      }
    };
    const onSuperseded = (payload: { message: string }) => {
      setSupersededMessage(payload.message);
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on(SOCKET_EVENTS.SESSION_RECOVERED, onRecovered);
    socket.on(SOCKET_EVENTS.WALLET_UPDATED, onWallet);
    socket.on(SOCKET_EVENTS.GAME_STATUS, onGameStatus);
    socket.on(SOCKET_EVENTS.STAGE_CHANGE, onStageChange);
    socket.on(SOCKET_EVENTS.ANSWER_EVALUATED, onEvaluated);
    socket.on(SOCKET_EVENTS.ANSWER_REVEALED, onAnswerRevealed);
    socket.on(SOCKET_EVENTS.LIFELINE_UPDATED, onLifeline);
    socket.on(SOCKET_EVENTS.ROOM_TURN, onRoomTurn);
    socket.on(SOCKET_EVENTS.LEADERBOARD_UPDATED, onLeaderboardUpdated);
    socket.on(SOCKET_EVENTS.SESSION_SUPERSEDED, onSuperseded);
    if (socket.connected) setConnected(true);

    return () => {
      noticeTimersRef.current.forEach((id) => window.clearTimeout(id));
      noticeTimersRef.current = [];
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off(SOCKET_EVENTS.SESSION_RECOVERED, onRecovered);
      socket.off(SOCKET_EVENTS.WALLET_UPDATED, onWallet);
      socket.off(SOCKET_EVENTS.GAME_STATUS, onGameStatus);
      socket.off(SOCKET_EVENTS.STAGE_CHANGE, onStageChange);
      socket.off(SOCKET_EVENTS.ANSWER_EVALUATED, onEvaluated);
      socket.off(SOCKET_EVENTS.ANSWER_REVEALED, onAnswerRevealed);
      socket.off(SOCKET_EVENTS.LIFELINE_UPDATED, onLifeline);
      socket.off(SOCKET_EVENTS.ROOM_TURN, onRoomTurn);
      socket.off(SOCKET_EVENTS.LEADERBOARD_UPDATED, onLeaderboardUpdated);
      socket.off(SOCKET_EVENTS.SESSION_SUPERSEDED, onSuperseded);
    };
  }, [
    loadState,
    loadTransactions,
    loadFinalLeaderboard,
    setConnected,
    setTeamState,
    setLastResult,
    setSupersededMessage,
    pushToast,
    syncServerTime,
    tab,
    user?.teamId,
  ]);

  const isGameCompleted = teamState?.session?.status === 'COMPLETED';

  useEffect(() => {
    if (tab === 'wallet') loadTransactions();
  }, [tab, loadTransactions]);

  useEffect(() => {
    if (isGameCompleted) {
      void loadFinalLeaderboard();
    }
  }, [isGameCompleted, loadFinalLeaderboard]);

  // 5-second background sync alongside real-time Socket.IO events (keeps Team reactive instantaneously)
  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.hidden || busy) return;
      loadState(true);
      if (tab === 'wallet') loadTransactions();
      if (isGameCompleted) void loadFinalLeaderboard(true);
    }, 5000);
    return () => window.clearInterval(id);
  }, [loadState, loadTransactions, loadFinalLeaderboard, tab, busy, isGameCompleted]);

  const activeAttempt = teamState?.activeAttempt ?? null;
  const roomActiveTurn = teamState?.roomActiveTurn ?? null;
  const isMyTurn = Boolean(roomActiveTurn && roomActiveTurn.teamId === user?.teamId);
  const waitingForHandler = !roomActiveTurn && !activeAttempt;
  const lockedByOtherTeam = Boolean(
    roomActiveTurn && roomActiveTurn.teamId !== user?.teamId,
  );
  const canBuyNow = isMyTurn && !activeAttempt && teamState?.session?.status === 'RUNNING';
  const session = teamState?.session ?? null;
  const currentStage = session?.currentStage ?? 'EASY';
  const stageCfg = STAGE_CONFIG[currentStage];

  const openPurchaseModal = (card: TeamQuestionCardDTO) => {
    const balance = teamState?.wallet.balance ?? 0;
    const cap = card.maxPurchaseAmount === null ? balance : Math.min(card.maxPurchaseAmount, balance);
    const initial = Math.min(
      Math.max(card.minPurchaseAmount, card.purchaseAmount),
      Math.max(card.minPurchaseAmount, cap),
    );
    setStakeAmount(initial);
    setSelectedCard(card);
  };

  const handlePurchase = async () => {
    if (!selectedCard) return;
    setBusy(true);
    try {
      await apiFetch('/team/questions/purchase', {
        method: 'POST',
        body: JSON.stringify({
          questionId: selectedCard.questionId,
          purchaseAmount: Math.round(stakeAmount),
          idempotencyKey: makeIdempotencyKey('buy'),
        }),
      });
      setSelectedCard(null);
      setAnswerDraft('');
      setLastResult(null);
      setExtraTimeOpen(false);
      await loadState();
    } catch (err) {
      pushToast('danger', (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleLifeline = async (type: 'FIFTY_FIFTY' | 'EXTRA_TIME' | 'SKIP', extra?: number) => {
    if (!activeAttempt) return;
    setBusy(true);
    try {
      await apiFetch<{ attempt: ActiveAttemptDTO; refunded: boolean }>(
        `/team/attempts/${activeAttempt.id}/lifeline`,
        {
          method: 'POST',
          body: JSON.stringify({
            type,
            extraSeconds: type === 'EXTRA_TIME' ? extra : undefined,
            idempotencyKey: makeIdempotencyKey(`life-${type.toLowerCase()}`),
          }),
        },
      );
      setExtraTimeOpen(false);
      await loadState();
    } catch (err) {
      pushToast('danger', (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitAnswer = async (value: string) => {
    if (!activeAttempt || !value.trim()) return;
    setBusy(true);
    try {
      const res = await apiFetch<{
        attempt: ActiveAttemptDTO;
        outcome: string;
        walletBalance: number;
      }>(`/team/attempts/${activeAttempt.id}/answer`, {
        method: 'POST',
        body: JSON.stringify({
          answer: value.trim(),
          idempotencyKey: makeIdempotencyKey('ans'),
        }),
      });
      setAnswerDraft('');
      if (res.outcome === 'ANSWERED_CORRECT') {
        setCheerEvent({
          key: res.attempt.id,
          netGain: res.attempt.result?.netChange ?? res.attempt.potentialProfit,
        });
      } else if (res.outcome === 'ANSWERED_WRONG' || res.outcome === 'EXPIRED') {
        setWrongEvent({
          key: res.attempt.id,
          loss: Math.abs(res.attempt.result?.netChange ?? res.attempt.purchaseAmount),
        });
      }
      await loadState();
    } catch (err) {
      pushToast('danger', (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const extraTimePreview = useMemo(() => {
    if (!activeAttempt) return null;
    return calculateCorrectPayout({
      purchaseAmount: activeAttempt.purchaseAmount,
      usedFiftyFifty: activeAttempt.lifelinesUsed.includes('FIFTY_FIFTY'),
      extraTimeSeconds: extraSeconds,
    });
  }, [activeAttempt, extraSeconds]);

  if (!teamState) {
    return (
      <AppShell title="IQ Arena" background="waiting">
        <div className="py-24 text-center text-sm font-semibold text-slate-700">
          Loading arena state...
        </div>
      </AppShell>
    );
  }

  // Dedicated Pre-Game Waiting Room shown before the Event Handler starts the game
  const isWaitingForGameStart =
    !session || session.status === 'CREATED' || session.status === 'READY';

  if (isWaitingForGameStart) {
    return (
      <AppShell
        title={teamState.team.name}
        subtitle={`${teamState.room.name} (${teamState.room.code})`}
        background="waiting"
        logoUrl={teamState.team.logoUrl}
        headerRight={
          <motion.div
            key={teamState.wallet.balance}
            initial={{ scale: 1.06 }}
            animate={{ scale: 1 }}
            className="liquid-glass-pill flex items-center gap-2 rounded-full px-3.5 py-1"
          >
            <Wallet className="h-4 w-4 text-[#1D4ED8]" />
            <span className="font-mono text-sm font-extrabold text-[#0F172A]">
              {formatCredits(teamState.wallet.balance)}
            </span>
          </motion.div>
        }
      >
        <motion.section
          key="team-waiting-room"
          initial={{ opacity: 0, y: 18, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -18, scale: 0.96 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="flex min-h-[calc(100vh-160px)] flex-col items-center justify-center px-4 pb-20 text-center"
        >
          <div className="liquid-glass-modal relative flex w-full max-w-lg flex-col items-center rounded-[34px] px-8 py-10 sm:px-10 sm:py-12">
            {/* Curved top glass sheen */}
            <span
              aria-hidden="true"
              className="liquid-glass-sheen pointer-events-none absolute inset-y-[-20%] w-[36%] bg-gradient-to-r from-transparent via-white/45 to-transparent"
            />

            {/* Pulsing Team / IQ Arena Emblem */}
            <div className="relative flex h-28 w-28 items-center justify-center">
              <span
                aria-hidden="true"
                className="absolute inset-0 rounded-full border-2 border-indigo-400/60 animate-ping"
              />
              <span
                aria-hidden="true"
                className="absolute inset-2 rounded-full border border-white/80 bg-white/40 backdrop-blur-sm"
              />
              {teamState.team.logoUrl ? (
                <img
                  src={teamState.team.logoUrl}
                  alt={`${teamState.team.name} logo`}
                  className="relative z-10 h-20 w-20 rounded-2xl border-2 border-white bg-slate-900 object-cover shadow-lg"
                />
              ) : (
                <IqArenaLogo size={76} className="relative z-10" />
              )}
            </div>

            <div className="mt-6 inline-flex items-center gap-2 rounded-full border border-indigo-200/90 bg-indigo-50/80 px-4 py-1 font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-indigo-900 shadow-sm">
              <span className="h-2 w-2 rounded-full bg-indigo-600 animate-pulse" />
              {session?.status === 'READY' ? 'Arena Ready • Launching Soon' : 'Stand By'}
            </div>

            <h1 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              {session?.status === 'READY'
                ? 'Game Starts Soon'
                : 'Waiting for Event Handler'}
            </h1>

            <p className="mt-2.5 max-w-sm text-sm font-medium text-slate-700">
              You are checked into{' '}
              <span className="font-bold text-slate-900">{teamState.room.name}</span>. This
              screen will automatically open the arena the instant the handler starts the game.
            </p>

            {/* Animated waiting dots + starting balance pill */}
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <div className="liquid-glass-pill inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold text-slate-800">
                <span className="flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-indigo-600 animate-bounce" />
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-indigo-600 animate-bounce"
                    style={{ animationDelay: '0.15s' }}
                  />
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-indigo-600 animate-bounce"
                    style={{ animationDelay: '0.3s' }}
                  />
                </span>
                <span>Waiting for launch</span>
              </div>

              <div className="liquid-glass-pill inline-flex items-center gap-1.5 rounded-full px-4 py-2 font-mono text-xs font-extrabold text-slate-900">
                <Coins className="h-3.5 w-3.5 text-amber-500" />
                {formatCredits(teamState.wallet.balance)} credits
              </div>
            </div>
          </div>
        </motion.section>
      </AppShell>
    );
  }

  return (
    <AppShell
      title={teamState.team.name}
      subtitle={`${teamState.room.name} (${teamState.room.code})`}
      stage={currentStage}
      background={isGameCompleted ? 'leaderboard' : 'default'}
      logoUrl={teamState.team.logoUrl}
      headerRight={
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex items-center gap-1.5 rounded-full border border-white/40 px-3.5 py-1 text-xs font-bold text-[#FFFFFF] shadow-[0_6px_16px_-6px_rgba(15,23,42,0.45),inset_0_1px_0_rgba(255,255,255,0.35)] backdrop-blur-md transition-colors duration-500"
            style={{ backgroundColor: 'var(--stage-primary)' }}
          >
            <span className="font-mono text-[10px] font-extrabold opacity-90">
              S{stageCfg.order}
            </span>
            <span>{stageCfg.label}</span>
          </div>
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
            {session?.status ?? 'NOT READY'}
          </Badge>
          <motion.div
            key={teamState.wallet.balance}
            initial={{ scale: 1.08 }}
            animate={{ scale: 1 }}
            className="liquid-glass-pill flex items-center gap-2 rounded-full px-3.5 py-1"
          >
            <Wallet className="h-4 w-4 text-[#1D4ED8]" />
            <span className="font-mono text-sm font-extrabold text-[#0F172A]">
              {formatCredits(teamState.wallet.balance)}
            </span>
          </motion.div>
        </div>
      }
    >
      {supersededMessage && (
        <div className="mb-5 flex items-center gap-3 rounded-2xl border border-rose-300 bg-rose-50 p-4 text-sm font-medium text-rose-700">
          <ShieldAlert className="h-5 w-5 shrink-0" />
          <span>{supersededMessage}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="mb-5 flex flex-wrap gap-2">
        {[
          {
            id: 'arena',
            label: isGameCompleted ? 'Final Leaderboard' : 'Question Arena',
            icon: isGameCompleted ? Trophy : Zap,
          },
          { id: 'wallet', label: 'Wallet Ledger', icon: History },
        ].map((item) => (
          <Button
            key={item.id}
            variant={tab === item.id ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setTab(item.id as TeamTab)}
          >
            <item.icon className="h-3.5 w-3.5" />
            {item.label}
          </Button>
        ))}
      </div>

      {tab === 'arena' && isGameCompleted && (
        <motion.div
          key="team-final-leaderboard"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-4"
        >
          <div className="flex flex-col items-center gap-2 text-center">
            <Badge tone="purple" className="px-3.5 py-1 text-xs uppercase tracking-wider">
              <Trophy className="h-3.5 w-3.5" /> Game Completed
            </Badge>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 drop-shadow-[0_2px_0_rgba(255,253,249,0.9)]">
              Top 10 Leaderboard
            </h2>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-700">
              All Rooms • Coins ↓ • Lifelines ↑ • Wrong ↑
            </p>
            {myFinalRank && (
              <div className="liquid-glass-pill mt-1 inline-flex flex-wrap items-center justify-center gap-2.5 rounded-full px-4 py-1.5 text-xs font-bold text-slate-900">
                <span className="font-mono font-extrabold text-arena-primary">
                  Your Rank: #{myFinalRank.rank}
                </span>
                <span className="text-slate-400">•</span>
                <span className="inline-flex items-center gap-1 font-mono font-extrabold">
                  <Coins className="h-3.5 w-3.5 text-amber-500" />
                  {formatCredits(myFinalRank.balance)}
                </span>
                <span className="text-slate-400">•</span>
                <span>{myFinalRank.lifelinesUsed} Lifelines</span>
                <span className="text-slate-400">•</span>
                <span className="text-rose-700">{myFinalRank.wrong} Wrong</span>
              </div>
            )}
          </div>

          {loadingLeaderboard && finalLeaderboard.length === 0 ? (
            <div className="glass-panel rounded-3xl py-12 text-center text-sm font-semibold text-slate-700">
              Loading final standings...
            </div>
          ) : (
            <LeaderboardTable
              entries={finalLeaderboard}
              highlightTeamId={teamState.team.id}
              showRoom
            />
          )}
        </motion.div>
      )}

      {tab === 'arena' && !isGameCompleted && (
        <div className="space-y-6">
          {/* Active Question Stage — Open Floating Canvas */}
          {activeAttempt ? (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className="py-2 sm:py-4"
            >
              <div className="grid gap-8 lg:grid-cols-12 lg:items-start">
                <div className="lg:col-span-8 space-y-6">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="accent">{STAGE_CONFIG[activeAttempt.stage].label}</Badge>
                    <Badge tone="purple">{activeAttempt.question.type.replace(/_/g, ' ')}</Badge>
                    <Badge tone="primary">
                      <Coins className="h-3 w-3" />
                      Paid {formatCredits(activeAttempt.purchaseAmount)}
                    </Badge>
                    <Badge tone="success">
                      <Sparkles className="h-3 w-3" />
                      Win Return: {formatCredits(activeAttempt.potentialReturn)}
                    </Badge>
                  </div>

                  <h2 className="font-display text-2xl sm:text-4xl font-extrabold leading-tight tracking-tight text-[#0F172A] drop-shadow-[0_1px_0_rgba(255,255,255,0.85)]">
                    {activeAttempt.question.text}
                  </h2>

                  {activeAttempt.question.imageUrl && (
                    <img
                      src={resolveImageUrl(activeAttempt.question.imageUrl)}
                      alt="Question visual"
                      referrerPolicy="no-referrer"
                      className="max-h-72 rounded-2xl object-contain shadow-lg"
                    />
                  )}

                  {activeAttempt.question.audioUrl && (
                    <div className="liquid-glass-pill max-w-lg rounded-2xl p-3">
                      <audio
                        controls
                        preload="metadata"
                        src={resolveMediaUrl(activeAttempt.question.audioUrl)}
                        className="w-full"
                      />
                    </div>
                  )}

                  {activeAttempt.status === 'PENDING_REVIEW' ? (
                    <div className="rounded-2xl border border-purple-300/80 bg-purple-50/90 backdrop-blur-sm p-5 text-sm text-purple-900 shadow-sm">
                      <p className="font-bold text-purple-950">Awaiting Event Handler Review</p>
                      <p className="mt-1">
                        Your descriptive answer{' '}
                        <span className="font-mono font-bold text-purple-950">
                          "{activeAttempt.submittedAnswer}"
                        </span>{' '}
                        has been locked in before the deadline. The handler is reviewing it now.
                      </p>
                    </div>
                  ) : activeAttempt.question.options.length > 0 ? (
                    <div className="grid gap-3.5 sm:grid-cols-2">
                      {activeAttempt.question.options.map((opt, idx) => {
                        const isRemoved = activeAttempt.removedOptions.includes(opt);
                        const letter = String.fromCharCode(65 + idx);
                        return (
                          <button
                            key={opt}
                            type="button"
                            disabled={isRemoved || busy || session?.isPaused}
                            onClick={() => handleSubmitAnswer(opt)}
                            className={cn(
                              'group flex items-center gap-3.5 rounded-2xl border p-4 text-left backdrop-blur-md transition-all',
                              isRemoved
                                ? 'border-slate-300/60 bg-white/40 text-slate-500 line-through cursor-not-allowed'
                                : 'border-white/90 bg-white/85 text-slate-900 shadow-[0_10px_28px_-12px_rgba(15,23,42,0.18)] hover:-translate-y-0.5 hover:border-arena-primary hover:bg-white hover:shadow-[0_16px_32px_-12px_rgba(29,78,216,0.28)]',
                            )}
                          >
                            <span
                              className={cn(
                                'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl font-mono text-sm font-bold transition-colors',
                                isRemoved
                                  ? 'bg-slate-200/80 text-slate-500'
                                  : 'bg-slate-900 text-white group-hover:bg-arena-primary',
                              )}
                            >
                              {letter}
                            </span>
                            <span className="text-sm sm:text-base font-bold">{opt}</span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleSubmitAnswer(answerDraft);
                      }}
                      className="flex flex-col gap-3 sm:flex-row"
                    >
                      <input
                        type="text"
                        inputMode="text"
                        value={answerDraft}
                        onChange={(e) => setAnswerDraft(e.target.value)}
                        placeholder="Type your answer..."
                        disabled={busy || session?.isPaused}
                        className="flex-1 rounded-2xl border border-white/90 bg-white/90 backdrop-blur-md px-4 py-3 text-sm font-semibold text-arena-text placeholder-slate-500 shadow-[0_10px_26px_-12px_rgba(15,23,42,0.18)] outline-none focus:border-arena-primary focus:bg-white focus:ring-4 focus:ring-arena-primary/15"
                      />
                      <Button
                        type="submit"
                        size="lg"
                        disabled={busy || !answerDraft.trim() || session?.isPaused}
                      >
                        Submit Answer
                      </Button>
                    </form>
                  )}
                </div>

                {/* Floating Timer + Lifelines Column */}
                <div className="lg:col-span-4 flex flex-col gap-4">
                  {activeAttempt.status === 'ACTIVE' && (
                    <div className="rounded-2xl shadow-[0_10px_28px_-12px_rgba(15,23,42,0.16)]">
                      <CountdownTimer
                        deadlineAt={activeAttempt.deadlineAt}
                        durationSeconds={activeAttempt.durationSeconds}
                        clockOffsetMs={clockOffsetMs}
                        isPaused={session?.isPaused}
                      />
                    </div>
                  )}

                  <div className="space-y-2.5 pt-1">
                    <p className="px-1 text-xs font-extrabold uppercase tracking-widest text-slate-700">
                      Lifelines (3 total • {Math.max(0, 3 - teamState.usedLifelinesInStage.length)} left
                      {teamState.lifelineUsedInCurrentStage ? ' • Stage Used' : ' • 1/stage'})
                    </p>

                    <Button
                      variant="secondary"
                      className="w-full justify-between"
                      disabled={
                        busy ||
                        activeAttempt.status !== 'ACTIVE' ||
                        session?.isPaused ||
                        Boolean(teamState.lifelineUsedInCurrentStage) ||
                        !activeAttempt.question.lifelines.fiftyFifty ||
                        teamState.usedLifelinesInStage.includes('FIFTY_FIFTY')
                      }
                      onClick={() => handleLifeline('FIFTY_FIFTY')}
                    >
                      <span
                        className={cn(
                          'flex items-center gap-2',
                          teamState.usedLifelinesInStage.includes('FIFTY_FIFTY') &&
                            'line-through decoration-2 decoration-rose-500/80 opacity-70',
                        )}
                      >
                        <Percent className="h-4 w-4 text-arena-purple" />
                        50-50
                      </span>
                      <span className="text-[11px] text-arena-muted">
                        {teamState.usedLifelinesInStage.includes('FIFTY_FIFTY')
                          ? 'Used'
                          : teamState.lifelineUsedInCurrentStage
                            ? '1/stage limit'
                            : '−50% profit'}
                      </span>
                    </Button>

                    <Button
                      variant="secondary"
                      className="w-full justify-between"
                      disabled={
                        busy ||
                        activeAttempt.status !== 'ACTIVE' ||
                        session?.isPaused ||
                        Boolean(teamState.lifelineUsedInCurrentStage) ||
                        !activeAttempt.question.lifelines.extraTime ||
                        teamState.usedLifelinesInStage.includes('EXTRA_TIME')
                      }
                      onClick={() => setExtraTimeOpen((v) => !v)}
                    >
                      <span
                        className={cn(
                          'flex items-center gap-2',
                          teamState.usedLifelinesInStage.includes('EXTRA_TIME') &&
                            'line-through decoration-2 decoration-rose-500/80 opacity-70',
                        )}
                      >
                        <Timer className="h-4 w-4 text-arena-accent" />
                        Extra Time
                      </span>
                      <span className="text-[11px] text-arena-muted">
                        {teamState.usedLifelinesInStage.includes('EXTRA_TIME')
                          ? 'Used'
                          : teamState.lifelineUsedInCurrentStage
                            ? '1/stage limit'
                            : '0–100s'}
                      </span>
                    </Button>

                    {extraTimeOpen &&
                      !teamState.lifelineUsedInCurrentStage &&
                      !teamState.usedLifelinesInStage.includes('EXTRA_TIME') &&
                      extraTimePreview && (
                      <div className="rounded-2xl border border-orange-200 bg-orange-50 p-3 space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-arena-muted">Add seconds:</span>
                          <span className="font-mono font-bold text-arena-accent">
                            +{extraSeconds}s (−{extraSeconds}% profit)
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={5}
                          value={extraSeconds}
                          onChange={(e) => setExtraSeconds(Number(e.target.value))}
                          className="w-full accent-orange-500"
                        />
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-arena-muted">New win return</span>
                          <span className="font-mono font-bold text-arena-text">
                            {formatCredits(extraTimePreview.potentialReturn)}
                          </span>
                        </div>
                        <Button
                          variant="accent"
                          size="sm"
                          className="w-full"
                          disabled={busy}
                          onClick={() => handleLifeline('EXTRA_TIME', extraSeconds)}
                        >
                          Activate +{extraSeconds}s
                        </Button>
                      </div>
                    )}

                    <Button
                      variant="danger"
                      className="w-full justify-between"
                      disabled={
                        busy ||
                        activeAttempt.status !== 'ACTIVE' ||
                        session?.isPaused ||
                        Boolean(teamState.lifelineUsedInCurrentStage) ||
                        !activeAttempt.question.lifelines.skip ||
                        teamState.usedLifelinesInStage.includes('SKIP')
                      }
                      onClick={() => handleLifeline('SKIP')}
                    >
                      <span
                        className={cn(
                          'flex items-center gap-2',
                          teamState.usedLifelinesInStage.includes('SKIP') &&
                            'line-through decoration-2 decoration-rose-500/80 opacity-70',
                        )}
                      >
                        <FastForward className="h-4 w-4" />
                        Skip Question
                      </span>
                      <span className="text-[11px] opacity-90">
                        {teamState.usedLifelinesInStage.includes('SKIP')
                          ? 'Used'
                          : teamState.lifelineUsedInCurrentStage
                            ? '1/stage limit'
                            : `Refund ${formatCredits(activeAttempt.purchaseAmount)}`}
                      </span>
                    </Button>
                  </div>
                </div>
              </div>
            </motion.div>
          ) : teamState.roomActiveAttempt ? (
            /* Live Read-Only Revealed Question — Open Floating Canvas */
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex flex-col gap-5 py-2 sm:py-4 lg:flex-row lg:items-start"
            >
              <div className="min-w-0 flex-1 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="warning">
                    <Lock className="h-3 w-3" /> {teamState.roomActiveAttempt.teamName}
                  </Badge>
                  <Badge tone="accent">
                    {STAGE_CONFIG[teamState.roomActiveAttempt.stage].label}
                  </Badge>
                  <Badge tone="primary">
                    <Coins className="h-3 w-3" />
                    Stake {formatCredits(teamState.roomActiveAttempt.purchaseAmount)}
                  </Badge>
                  <Badge tone="neutral">Live Reveal</Badge>
                </div>
                <CountdownTimer
                  compact
                  deadlineAt={teamState.roomActiveAttempt.deadlineAt}
                  durationSeconds={teamState.roomActiveAttempt.durationSeconds}
                  clockOffsetMs={clockOffsetMs}
                  isPaused={session?.isPaused}
                />
              </div>

              <h2 className="font-display text-2xl sm:text-4xl font-extrabold leading-tight tracking-tight text-[#0F172A] drop-shadow-[0_1px_0_rgba(255,255,255,0.85)]">
                {teamState.roomActiveAttempt.question.text}
              </h2>

              {teamState.roomActiveAttempt.question.imageUrl && (
                <img
                  src={resolveImageUrl(teamState.roomActiveAttempt.question.imageUrl)}
                  alt="Question visual"
                  referrerPolicy="no-referrer"
                  className="max-h-72 rounded-2xl object-contain shadow-lg"
                />
              )}

              {teamState.roomActiveAttempt.question.audioUrl && (
                <div className="liquid-glass-pill max-w-lg rounded-2xl p-3">
                  <audio
                    controls
                    preload="metadata"
                    src={resolveMediaUrl(teamState.roomActiveAttempt.question.audioUrl)}
                    className="w-full"
                  />
                </div>
              )}

              {teamState.roomActiveAttempt.question.options.length > 0 && (
                <div className="grid gap-3.5 sm:grid-cols-2">
                  {teamState.roomActiveAttempt.question.options.map((opt, idx) => {
                    const isRemoved = teamState.roomActiveAttempt!.removedOptions.includes(opt);
                    const letter = String.fromCharCode(65 + idx);
                    return (
                      <div
                        key={opt}
                        className={cn(
                          'flex items-center gap-3.5 rounded-2xl border p-4 text-left backdrop-blur-md',
                          isRemoved
                            ? 'border-slate-300/60 bg-white/40 text-slate-500 line-through'
                            : 'border-white/90 bg-white/80 text-slate-900 shadow-[0_10px_28px_-12px_rgba(15,23,42,0.16)]',
                        )}
                      >
                        <span
                          className={cn(
                            'flex h-8 w-8 shrink-0 items-center justify-center rounded-xl font-mono text-sm font-bold',
                            isRemoved
                              ? 'bg-slate-200/80 text-slate-500'
                              : 'bg-slate-900 text-white',
                          )}
                        >
                          {letter}
                        </span>
                        <span className="text-sm sm:text-base font-bold">{opt}</span>
                      </div>
                    );
                  })}
                </div>
              )}

              <LifelineAlertPill
                alert={
                  lifelineAlert &&
                  lifelineAlert.attemptId === teamState.roomActiveAttempt.attemptId
                    ? lifelineAlert
                    : null
                }
              />
              </div>

              <StageLifelinesBar
                stageLabel={stageCfg.label}
                stageOrder={stageCfg.order}
                usedLifelines={teamState.usedLifelinesInStage}
                stageUsed={Boolean(teamState.lifelineUsedInCurrentStage)}
                answerNotice={answerNotice}
                onDismissAnswer={() => setAnswerNotice(null)}
              />
            </motion.div>
          ) : (
            /* Floating 3D Mystery Gift Box Field — NO outer card wrapper */
            <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
            <section className="min-w-0 flex-1 space-y-5 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-3 px-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-[#0F172A]">
                    {stageCfg.label} Stage
                  </h2>
                  {isMyTurn && session?.status === 'RUNNING' && (
                    <span
                      className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold text-white shadow-md"
                      style={{ backgroundColor: 'var(--stage-primary)' }}
                    >
                      <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
                      Your Turn — Pick 1
                    </span>
                  )}
                  {waitingForHandler && session?.status === 'RUNNING' && (
                    <span className="liquid-glass-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold text-slate-800">
                      <Lock className="h-3 w-3" />
                      Stand by
                    </span>
                  )}
                  {lockedByOtherTeam && roomActiveTurn && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50/90 backdrop-blur-sm border border-amber-300 px-3 py-1 text-xs font-bold text-amber-900 shadow-sm">
                      <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
                      {roomActiveTurn.teamName}
                      {roomActiveTurn.phase === 'ANSWERING' && roomActiveTurn.deadlineAt && roomActiveTurn.durationSeconds && (
                        <CountdownTimer
                          compact
                          deadlineAt={roomActiveTurn.deadlineAt}
                          durationSeconds={roomActiveTurn.durationSeconds}
                          clockOffsetMs={clockOffsetMs}
                          isPaused={session?.isPaused}
                        />
                      )}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <Badge tone="neutral" className="bg-white/80 backdrop-blur-sm">
                    {stageCfg.maxPurchaseAmount === null
                      ? 'No Limit • All-In'
                      : `${formatCredits(stageCfg.minPurchaseAmount)}–${formatCredits(stageCfg.maxPurchaseAmount)}`}
                  </Badge>
                  <Badge tone="success">{teamState.stageSummary.correct} W</Badge>
                  <Badge tone="danger">
                    {teamState.stageSummary.wrong + teamState.stageSummary.expired} L
                  </Badge>
                  <Badge tone="warning">{teamState.stageSummary.skipped} S</Badge>
                </div>
              </div>

              {lifelineAlert && lifelineAlert.type === 'SKIP' && (
                <div className="px-1">
                  <LifelineAlertPill alert={lifelineAlert} />
                </div>
              )}

              <div className="grid grid-cols-5 gap-x-5 gap-y-8 px-2 py-4 sm:grid-cols-6 sm:gap-x-7 sm:gap-y-10 md:grid-cols-10 md:gap-x-5 md:gap-y-10">
                {teamState.questions.map((card, idx) => {
                  const isAvailable = card.status === 'AVAILABLE';
                  const hasMinBalance = teamState.wallet.balance >= card.minPurchaseAmount;
                  const canClick = isAvailable && canBuyNow && hasMinBalance;
                  return (
                    <div
                      key={card.questionId}
                      data-quake-piece
                      className="mx-auto w-full max-w-[68px]"
                    >
                      <GiftBoxTile
                        order={card.order}
                        index={idx}
                        stage={card.stage}
                        status={card.status}
                        canClick={canClick}
                        onClick={() => openPurchaseModal(card)}
                      />
                    </div>
                  );
                })}
              </div>
            </section>

            <StageLifelinesBar
              stageLabel={stageCfg.label}
              stageOrder={stageCfg.order}
              usedLifelines={teamState.usedLifelinesInStage}
              stageUsed={Boolean(teamState.lifelineUsedInCurrentStage)}
              answerNotice={answerNotice}
              onDismissAnswer={() => setAnswerNotice(null)}
            />
            </div>
          )}
        </div>
      )}

      {tab === 'wallet' && (
        <Panel title="Wallet Transaction Ledger" subtitle="Immutable append-only history">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead>
                <tr className="border-b border-white/65 text-xs font-bold uppercase tracking-[0.12em] text-slate-700">
                  <th className="py-2.5 pr-3">Time</th>
                  <th className="py-2.5 pr-3">Type</th>
                  <th className="py-2.5 pr-3">Description</th>
                  <th className="py-2.5 pr-3 text-right">Amount</th>
                  <th className="py-2.5 text-right">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/50">
                {transactions.map((tx) => (
                  <tr key={tx.id}>
                    <td className="py-2.5 pr-3 font-mono text-xs text-arena-muted">
                      {new Date(tx.createdAt).toLocaleTimeString()}
                    </td>
                    <td className="py-2.5 pr-3">
                      <Badge
                        tone={
                          tx.amount > 0 ? 'success' : tx.type === 'PURCHASE' ? 'primary' : 'danger'
                        }
                      >
                        {tx.type}
                      </Badge>
                    </td>
                    <td className="py-2.5 pr-3 text-arena-text">{tx.description}</td>
                    <td
                      className={cn(
                        'py-2.5 pr-3 text-right font-mono font-bold',
                        tx.amount >= 0 ? 'text-emerald-600' : 'text-rose-600',
                      )}
                    >
                      {tx.amount >= 0 ? '+' : ''}
                      {formatCredits(tx.amount)}
                    </td>
                    <td className="py-2.5 text-right font-mono font-bold text-arena-text">
                      {formatCredits(tx.balanceAfter)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {/* Purchase Confirmation Modal */}
      <AnimatePresence>
        {selectedCard && (() => {
          const isUnlimited = selectedCard.maxPurchaseAmount === null;
          const minStake = selectedCard.minPurchaseAmount;
          const maxAllowed =
            selectedCard.maxPurchaseAmount === null
              ? teamState.wallet.balance
              : Math.min(selectedCard.maxPurchaseAmount, teamState.wallet.balance);
          const isStakeValid =
            Number.isInteger(stakeAmount) &&
            stakeAmount >= minStake &&
            (selectedCard.maxPurchaseAmount === null ||
              stakeAmount <= selectedCard.maxPurchaseAmount) &&
            stakeAmount <= teamState.wallet.balance;

          const clampPreset = (val: number) =>
            setStakeAmount(Math.max(minStake, Math.min(maxAllowed, Math.round(val / 50) * 50 || minStake)));

          return (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-sm"
              onClick={() => !busy && setSelectedCard(null)}
            >
              <motion.div
                initial={{ scale: 0.94, opacity: 0, filter: 'blur(6px)' }}
                animate={{ scale: 1, opacity: 1, filter: 'blur(0px)' }}
                exit={{ scale: 0.94, opacity: 0, filter: 'blur(4px)' }}
                transition={{ type: 'spring', stiffness: 260, damping: 24 }}
                onClick={(e) => e.stopPropagation()}
                className="liquid-glass-modal w-full max-w-md rounded-3xl p-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge tone="accent">
                    {STAGE_CONFIG[selectedCard.stage].label} • Q{selectedCard.order}
                  </Badge>
                  <Badge tone="purple">
                    {isUnlimited
                      ? 'No Limit • All-In'
                      : `Range: ${formatCredits(minStake)} – ${formatCredits(selectedCard.maxPurchaseAmount!)}`}
                  </Badge>
                </div>
                <h3 className="mt-3 font-display text-2xl font-bold text-arena-text">
                  Choose Your Stake
                </h3>
                <p className="mt-2 text-sm text-arena-muted">
                  {isUnlimited ? (
                    <>
                      Wildcard round — no upper limit! Enter any amount up to your full balance of{' '}
                      <span className="font-mono font-bold text-arena-text">
                        {formatCredits(teamState.wallet.balance)}
                      </span>{' '}
                      credits and go all in.
                    </>
                  ) : (
                    <>
                      Only one team can answer at a time in this room. Enter an amount between{' '}
                      <span className="font-mono font-bold text-arena-text">
                        {formatCredits(minStake)}
                      </span>{' '}
                      and{' '}
                      <span className="font-mono font-bold text-arena-text">
                        {formatCredits(selectedCard.maxPurchaseAmount!)}
                      </span>{' '}
                      credits.
                    </>
                  )}
                </p>

                <div className="mt-5 space-y-3 rounded-2xl border border-white/75 bg-white/45 p-4 backdrop-blur-sm">
                  <div className="flex items-center gap-3">
                    <input
                      type="number"
                      min={minStake}
                      max={maxAllowed}
                      step={50}
                      value={Number.isNaN(stakeAmount) ? '' : stakeAmount}
                      onChange={(e) => setStakeAmount(Number(e.target.value))}
                      className="liquid-glass-input w-full rounded-2xl px-3.5 py-2.5 font-mono text-lg font-bold text-slate-900 outline-none"
                    />
                  </div>
                  <input
                    type="range"
                    min={minStake}
                    max={Math.max(minStake, maxAllowed)}
                    step={50}
                    value={Math.min(Math.max(stakeAmount || minStake, minStake), Math.max(minStake, maxAllowed))}
                    onChange={(e) => setStakeAmount(Number(e.target.value))}
                    className="w-full accent-orange-500"
                  />
                  <div className="grid grid-cols-4 gap-2">
                    {[
                      { label: 'Min', value: minStake },
                      { label: '25%', value: maxAllowed * 0.25 },
                      { label: '50%', value: maxAllowed * 0.5 },
                      { label: isUnlimited ? 'All In' : 'Max', value: maxAllowed },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() =>
                          preset.label === 'Min'
                            ? setStakeAmount(minStake)
                            : preset.label === 'Max' || preset.label === 'All In'
                              ? setStakeAmount(maxAllowed)
                              : clampPreset(preset.value)
                        }
                        className={cn(
                          'rounded-xl border py-1.5 text-xs font-bold shadow-sm transition',
                          preset.label === 'All In'
                            ? 'border-amber-400/90 bg-amber-100/80 text-amber-950 hover:bg-amber-200'
                            : 'border-white/80 bg-white/60 text-slate-800 hover:border-arena-primary hover:bg-white/90 hover:text-arena-primary',
                        )}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                  {!isStakeValid && (
                    <p className="text-xs font-semibold text-rose-600">
                      Stake must be an integer between {formatCredits(minStake)} and{' '}
                      {formatCredits(maxAllowed)}.
                    </p>
                  )}
                </div>

                <div className="mt-4 space-y-2 rounded-2xl border border-white/75 bg-white/40 p-4 text-sm backdrop-blur-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-700 font-medium">Purchase Cost</span>
                    <span className="font-mono font-bold text-rose-600">
                      −{formatCredits(stakeAmount || 0)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-700 font-medium">Potential Return (2×)</span>
                    <span className="font-mono font-bold text-emerald-700">
                      +{formatCredits((stakeAmount || 0) * 2)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-700 font-medium">Time Limit</span>
                    <span className="font-mono font-bold text-arena-primary">
                      {selectedCard.durationSeconds} seconds
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-white/60 pt-2">
                    <span className="text-slate-700 font-medium">Balance After Debit</span>
                    <span className="font-mono font-bold text-slate-900">
                      {formatCredits(teamState.wallet.balance - (stakeAmount || 0))}
                    </span>
                  </div>
                </div>

                <div className="mt-6 flex gap-3">
                  <Button
                    variant="secondary"
                    className="flex-1"
                    disabled={busy}
                    onClick={() => setSelectedCard(null)}
                  >
                    Cancel
                  </Button>
                  <Button
                    variant="accent"
                    className="flex-1"
                    disabled={busy || !isStakeValid || !canBuyNow}
                    onClick={handlePurchase}
                  >
                    {busy ? 'Unlocking...' : `Buy for ${formatCredits(stakeAmount || 0)}`}
                  </Button>
                </div>
              </motion.div>
            </motion.div>
          );
        })()}
      </AnimatePresence>
      {/* Non-blocking random victory cheer animation on correct answers */}
      <VictoryCheerOverlay
        triggerKey={cheerEvent?.key ?? null}
        netGain={cheerEvent?.netGain ?? 0}
        subtitle={cheerEvent?.subtitle ?? null}
      />
      {/* Non-blocking whole-page earthquake animation on wrong/expired answers */}
      <WrongEarthquakeOverlay
        triggerKey={wrongEvent?.key ?? null}
        loss={wrongEvent?.loss ?? 0}
        subtitle={wrongEvent?.subtitle ?? null}
      />
    </AppShell>
  );
}
