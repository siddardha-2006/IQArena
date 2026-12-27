import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Activity,
  BookOpen,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FileText,
  Image as ImageIcon,
  KeyRound,
  LayoutDashboard,
  ListChecks,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Shield,
  Square,
  Trash2,
  Trophy,
  Upload,
  UserCog,
  Users,
  Volume2,
  Wallet,
} from 'lucide-react';
import {
  DEFAULT_GAME_RULES,
  FILL_IN_BLANK_MODES,
  QUESTION_TYPES,
  QUESTION_TYPE_LABELS,
  STAGES,
  STAGE_CONFIG,
  extractGoogleDriveFileId,
  type FillInBlankMode,
  type LeaderboardEntryDTO,
  type QuestionType,
  type Stage,
} from '@cdc/shared';
import { AppShell } from '../../layouts/AppShell';
import { API_BASE, apiFetch, getExportUrl, resolveImageUrl, resolveMediaUrl } from '../../lib/api';
import { formatCredits, makeIdempotencyKey } from '../../lib/cn';
import { useGameStore } from '../../stores/gameStore';
import { Badge, Button, Panel, StatCard } from '../../components/ui/Primitives';
import { LeaderboardTable } from '../leaderboard/LeaderboardTable';
import { BulkQuestionImportPanel } from './BulkQuestionImportPanel';

type AdminTab = 'overview' | 'rooms' | 'handlers' | 'teams' | 'questions' | 'leaderboard' | 'logs';

interface AdminOverview {
  stats: {
    totalRooms: number;
    runningRooms: number;
    totalTeams: number;
    onlineTeams: number;
    totalHandlers: number;
    totalQuestions: number;
    activeSessions: number;
  };
  questionsByStage: Record<Stage, number>;
}

interface AdminRoomRow {
  id: string;
  name: string;
  code: string;
  status: string;
  assignedHandlerId: string | null;
  assignedHandlerUsername: string | null;
  defaultWalletBalance: number;
  teamCount: number;
  onlineCount: number;
  activeSessionId: string | null;
  currentStage: Stage | null;
}

interface AdminHandlerRow {
  id: string;
  username: string;
  displayName: string;
  isActive: boolean;
  assignedRoomId: string | null;
  roomCode: string | null;
  roomName: string | null;
}

interface AdminTeamRow {
  id: string;
  name: string;
  username: string;
  roomId: string;
  roomCode: string;
  logoUrl?: string;
  backgroundImageUrl?: string;
  balance: number;
  isOnline: boolean;
}

interface AdminQuestionRow {
  id: string;
  stage: Stage;
  type: QuestionType;
  mediaMode?: FillInBlankMode;
  text: string;
  imageUrl?: string;
  audioUrl?: string;
  options: string[];
  correctAnswer: string;
  purchaseAmount: number;
  durationSeconds?: number | null;
  isPublished?: boolean;
}

interface AuditRow {
  id: string;
  actorUsername: string;
  actorRole: string;
  action: string;
  createdAt: string;
}

export function AdminDashboard() {
  const pushToast = useGameStore((s) => s.pushToast);
  const [tab, setTab] = useState<AdminTab>('overview');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [rooms, setRooms] = useState<AdminRoomRow[]>([]);
  const [handlers, setHandlers] = useState<AdminHandlerRow[]>([]);
  const [teams, setTeams] = useState<AdminTeamRow[]>([]);
  const [questions, setQuestions] = useState<AdminQuestionRow[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntryDTO[]>([]);
  const [logs, setLogs] = useState<AuditRow[]>([]);
  const [stageFilter, setStageFilter] = useState<string>('');
  const [busy, setBusy] = useState(false);

  // Forms
  const [newRoomName, setNewRoomName] = useState('');
  const [newRoomCode, setNewRoomCode] = useState('');
  const [newRoomHandlerId, setNewRoomHandlerId] = useState('');
  const [newHandlerName, setNewHandlerName] = useState('');
  const [newHandlerUser, setNewHandlerUser] = useState('');
  const [newHandlerPass, setNewHandlerPass] = useState('');
  const [showHandlerPass, setShowHandlerPass] = useState(false);
  const [newHandlerRoomId, setNewHandlerRoomId] = useState('');
  const [resetPassHandlerId, setResetPassHandlerId] = useState<string | null>(null);
  const [resetPassValue, setResetPassValue] = useState('');
  const [newTeamName, setNewTeamName] = useState('');
  const [newTeamUser, setNewTeamUser] = useState('');
  const [newTeamPass, setNewTeamPass] = useState('Team@1234');
  const [newTeamRoom, setNewTeamRoom] = useState('');
  const [newTeamLogo, setNewTeamLogo] = useState('');
  const [newTeamBg, setNewTeamBg] = useState('');
  const [adjustTeamId, setAdjustTeamId] = useState('');
  const [adjustAmount, setAdjustAmount] = useState(500);
  const [adjustReason, setAdjustReason] = useState('Bonus correction');

  const [qStage, setQStage] = useState<Stage | ''>('');
  const [qType, setQType] = useState<QuestionType>('MCQ');
  const [qMediaMode, setQMediaMode] = useState<FillInBlankMode>('TEXT');
  const [qText, setQText] = useState('');
  const [qImageUrl, setQImageUrl] = useState('');
  const [imgPreviewStatus, setImgPreviewStatus] = useState<'idle' | 'loading' | 'loaded' | 'error'>('idle');
  const [qAudioUrl, setQAudioUrl] = useState('');
  const [qAudioName, setQAudioName] = useState('');
  const [uploadingAudio, setUploadingAudio] = useState(false);
  const [qOptions, setQOptions] = useState<[string, string, string, string]>(['', '', '', '']);
  const [qCorrectIdx, setQCorrectIdx] = useState<number>(0);
  const [qBlankAnswer, setQBlankAnswer] = useState('');
  const [qDuration, setQDuration] = useState<string>('');
  const [qIsPublished, setQIsPublished] = useState<boolean>(true);
  const [typeFilter, setTypeFilter] = useState<string>('');
  const [publishFilter, setPublishFilter] = useState<string>('');
  const [deleteStageTarget, setDeleteStageTarget] = useState<Stage | ''>('');
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<Set<string>>(new Set());
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const questionFormRef = useRef<HTMLDivElement>(null);

  const loadAll = useCallback(async (silent = false) => {
    try {
      const [ov, rm, hd, tm, lb, lg] = await Promise.all([
        apiFetch<AdminOverview>('/admin/overview'),
        apiFetch<{ rooms: AdminRoomRow[] }>('/admin/rooms'),
        apiFetch<{ handlers: AdminHandlerRow[] }>('/admin/handlers'),
        apiFetch<{ teams: AdminTeamRow[] }>('/admin/teams'),
        apiFetch<{ leaderboard: LeaderboardEntryDTO[] }>('/admin/leaderboard'),
        apiFetch<{ logs: AuditRow[] }>('/admin/audit-logs'),
      ]);
      setOverview(ov);
      setRooms(rm.rooms);
      setHandlers(hd.handlers);
      setTeams(tm.teams);
      setLeaderboard(lb.leaderboard);
      setLogs(lg.logs);
      if (!newTeamRoom && rm.rooms[0]) setNewTeamRoom(rm.rooms[0].id);
      if (!adjustTeamId && tm.teams[0]) setAdjustTeamId(tm.teams[0].id);
    } catch (err) {
      if (!silent) pushToast('danger', (err as Error).message);
    }
  }, [pushToast, newTeamRoom, adjustTeamId]);

  const loadQuestions = useCallback(async (silent = false) => {
    try {
      const params = new URLSearchParams({ limit: '150' });
      if (stageFilter) params.set('stage', stageFilter);
      if (typeFilter) params.set('type', typeFilter);
      if (publishFilter) params.set('published', publishFilter);
      const data = await apiFetch<{ questions: AdminQuestionRow[] }>(
        `/admin/questions?${params.toString()}`,
      );
      setQuestions(data.questions);
    } catch (err) {
      if (!silent) pushToast('danger', (err as Error).message);
    }
  }, [stageFilter, typeFilter, publishFilter, pushToast]);

  // Initial load + 5-second live data polling (keeps all tabs & leaderboard fresh)
  useEffect(() => {
    loadAll();
    const id = window.setInterval(() => {
      if (document.hidden) return;
      loadAll(true);
      if (tab === 'questions') loadQuestions(true);
    }, 5000);
    return () => window.clearInterval(id);
  }, [loadAll, loadQuestions, tab]);

  const previewDriveFileId = extractGoogleDriveFileId(qImageUrl);
  const previewImageSrc = resolveImageUrl(qImageUrl);

  useEffect(() => {
    setImgPreviewStatus(previewImageSrc ? 'loading' : 'idle');
  }, [previewImageSrc]);

  useEffect(() => {
    if (tab === 'questions') loadQuestions();
  }, [tab, loadQuestions]);

  const roomAction = async (
    roomId: string,
    mode: 'prepare' | 'START' | 'PAUSE' | 'RESUME' | 'END' | 'SET_STAGE',
    stage?: Stage,
  ) => {
    setBusy(true);
    try {
      if (mode === 'prepare') {
        const res = await apiFetch<{ questionCount: number }>(`/admin/sessions/${roomId}/prepare`, {
          method: 'POST',
        });
        pushToast('success', `Session prepared (${res.questionCount} shuffled questions)`);
      } else {
        await apiFetch(`/admin/sessions/${roomId}/control`, {
          method: 'POST',
          body: JSON.stringify({ action: mode, stage }),
        });
        pushToast('success', `Room ${mode}${stage ? ` → ${stage}` : ''}`);
      }
      await loadAll();
    } catch (err) {
      pushToast('danger', (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleCreateRoom = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/admin/rooms', {
        method: 'POST',
        body: JSON.stringify({
          name: newRoomName,
          code: newRoomCode,
          defaultWalletBalance: DEFAULT_GAME_RULES.defaultWalletBalance,
          assignedHandlerId: newRoomHandlerId || null,
        }),
      });
      setNewRoomName('');
      setNewRoomCode('');
      setNewRoomHandlerId('');
      pushToast('success', 'Room created');
      await loadAll();
    } catch (err) {
      pushToast('danger', (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleCreateHandler = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/admin/handlers', {
        method: 'POST',
        body: JSON.stringify({
          username: newHandlerUser.trim().toLowerCase(),
          displayName: newHandlerName.trim() || undefined,
          password: newHandlerPass,
          assignedRoomId: newHandlerRoomId || null,
        }),
      });
      setNewHandlerName('');
      setNewHandlerUser('');
      setNewHandlerPass('');
      setNewHandlerRoomId('');
      setShowHandlerPass(false);
      pushToast('success', 'Event handler created');
      await loadAll();
    } catch (err) {
      pushToast('danger', (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleAssignHandlerRoom = async (handler: AdminHandlerRow, roomId: string) => {
    setBusy(true);
    try {
      await apiFetch(`/admin/handlers/${handler.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ assignedRoomId: roomId || null }),
      });
      const roomLabel = roomId
        ? rooms.find((r) => r.id === roomId)?.code ?? 'selected room'
        : 'Unassigned';
      pushToast('success', `${handler.username} → ${roomLabel}`);
      await loadAll();
    } catch (err) {
      pushToast('danger', (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleResetHandlerPassword = async (handler: AdminHandlerRow) => {
    if (resetPassValue.length < 6) {
      pushToast('warning', 'New password must be at least 6 characters.');
      return;
    }
    setBusy(true);
    try {
      await apiFetch(`/admin/handlers/${handler.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ password: resetPassValue }),
      });
      setResetPassHandlerId(null);
      setResetPassValue('');
      pushToast('success', `Password updated for ${handler.username}`);
    } catch (err) {
      pushToast('danger', (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteHandler = async (handler: AdminHandlerRow) => {
    const confirmed = window.confirm(
      `Delete event handler "${handler.displayName}" (@${handler.username})?\n\n${
        handler.roomCode
          ? `Room ${handler.roomCode} will become unassigned and available for another handler.`
          : 'Their login will be removed immediately.'
      }`,
    );
    if (!confirmed) return;
    setBusy(true);
    try {
      await apiFetch(`/admin/handlers/${handler.id}`, { method: 'DELETE' });
      if (resetPassHandlerId === handler.id) {
        setResetPassHandlerId(null);
        setResetPassValue('');
      }
      pushToast('success', `Deleted handler ${handler.username}`);
      await loadAll();
    } catch (err) {
      pushToast('danger', (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleCreateTeam = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/admin/teams', {
        method: 'POST',
        body: JSON.stringify({
          name: newTeamName,
          username: newTeamUser,
          password: newTeamPass,
          roomId: newTeamRoom,
          logoUrl: newTeamLogo.trim(),
          backgroundImageUrl: newTeamBg.trim(),
        }),
      });
      setNewTeamName('');
      setNewTeamUser('');
      setNewTeamLogo('');
      setNewTeamBg('');
      pushToast('success', 'Team account created');
      await loadAll();
    } catch (err) {
      pushToast('danger', (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleResetGame = async () => {
    const typed = window.prompt(
      '⚠️ RESET ENTIRE GAME?\n\nThis will restore ALL rooms back to initial pre-game state:\n• Clear all answers, purchases, lifelines, submissions, and wallets\n• Restore every team balance back to its initial deposit (100,000)\n• Re-shuffle questions and move all teams back to the Waiting Room\n\nRooms, Teams (logos/backgrounds), Handlers, Admin, and Question Bank will stay SAFE.\n\nType RESET to confirm:',
    );
    if (typed !== 'RESET') {
      if (typed !== null) {
        pushToast('warning', 'Reset cancelled — you must type RESET in capitals to confirm.');
      }
      return;
    }

    setBusy(true);
    try {
      const res = await apiFetch<{
        ok: boolean;
        roomsReset: number;
        preparedRooms: number;
        activeQuestionsCount: number;
      }>('/admin/game/reset', { method: 'POST' });
      setSelectedQuestionIds(new Set());
      pushToast(
        'success',
        res.preparedRooms > 0
          ? `Game reset complete — ${res.preparedRooms} room(s) restored to initial READY state.`
          : `Game reset complete — ${res.roomsReset} room(s) cleared (no active questions to shuffle).`,
      );
      await loadAll();
    } catch (err) {
      pushToast('danger', (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteRoom = async (room: AdminRoomRow) => {
    const confirmed = window.confirm(
      `Delete room "${room.name}" (${room.code}) and its ${room.teamCount} team(s)?\n\nAssigned event handlers will be unassigned (not deleted). This cannot be undone.`,
    );
    if (!confirmed) return;
    setBusy(true);
    try {
      const res = await apiFetch<{ ok: boolean; deletedTeamsCount: number }>(
        `/admin/rooms/${room.id}`,
        { method: 'DELETE' },
      );
      if (newTeamRoom === room.id) setNewTeamRoom('');
      pushToast(
        'success',
        `Deleted ${room.name} (${res.deletedTeamsCount} team(s) removed)`,
      );
      await loadAll();
    } catch (err) {
      pushToast('danger', (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteTeam = async (team: AdminTeamRow) => {
    const confirmed = window.confirm(
      `Delete team "${team.name}" (${team.username})?\n\nTheir login will be removed immediately and they will disappear from the leaderboard.`,
    );
    if (!confirmed) return;
    setBusy(true);
    try {
      await apiFetch(`/admin/teams/${team.id}`, { method: 'DELETE' });
      if (adjustTeamId === team.id) setAdjustTeamId('');
      pushToast('success', `Deleted team ${team.name}`);
      await loadAll();
    } catch (err) {
      pushToast('danger', (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteQuestion = async (q: AdminQuestionRow) => {
    const confirmed = window.confirm(
      `Delete this ${STAGE_CONFIG[q.stage].label} question?\n\n"${q.text.slice(0, 100)}"`,
    );
    if (!confirmed) return;
    setBusy(true);
    try {
      await apiFetch(`/admin/questions/${q.id}`, { method: 'DELETE' });
      if (editingQuestionId === q.id) {
        resetQuestionForm();
      }
      setSelectedQuestionIds((prev) => {
        const next = new Set(prev);
        next.delete(q.id);
        return next;
      });
      pushToast('success', 'Question deleted');
      await loadQuestions();
      await loadAll(true);
    } catch (err) {
      pushToast('danger', (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePublishQuestion = async (q: AdminQuestionRow) => {
    const nextPublished = q.isPublished === false;
    setBusy(true);
    try {
      await apiFetch(`/admin/questions/${q.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isPublished: nextPublished }),
      });
      pushToast(
        'success',
        nextPublished
          ? 'Published — now visible to teams!'
          : 'Unpublished — hidden from teams.',
      );
      await loadQuestions();
      await loadAll(true);
    } catch (err) {
      pushToast('danger', (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleBulkPublish = async (
    isPublished: boolean,
    mode: 'stage' | 'selected',
  ) => {
    const body =
      mode === 'stage'
        ? { stage: deleteStageTarget, isPublished }
        : { questionIds: Array.from(selectedQuestionIds), isPublished };
    if (mode === 'stage' && !deleteStageTarget) return;
    if (mode === 'selected' && selectedQuestionIds.size === 0) return;

    setBusy(true);
    try {
      const res = await apiFetch<{ ok: boolean; updatedCount: number }>(
        '/admin/questions/bulk-publish',
        {
          method: 'POST',
          body: JSON.stringify(body),
        },
      );
      pushToast(
        'success',
        `${isPublished ? 'Published' : 'Unpublished'} ${res.updatedCount} question(s).`,
      );
      if (mode === 'selected') setSelectedQuestionIds(new Set());
      await loadQuestions();
      await loadAll(true);
    } catch (err) {
      pushToast('danger', (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteQuestionsByStage = async () => {
    if (!deleteStageTarget) return;
    const count = overview?.questionsByStage[deleteStageTarget] ?? 0;
    const stageLabel = STAGE_CONFIG[deleteStageTarget].label;
    const confirmed = window.confirm(
      `Delete ALL ${count} active question(s) in the ${stageLabel} stage?\n\nThis will remove them from the question bank immediately.`,
    );
    if (!confirmed) return;
    setBusy(true);
    try {
      const res = await apiFetch<{ ok: boolean; deletedCount: number }>(
        '/admin/questions/bulk-delete',
        {
          method: 'POST',
          body: JSON.stringify({ stage: deleteStageTarget }),
        },
      );
      setSelectedQuestionIds(new Set());
      setDeleteStageTarget('');
      pushToast('success', `Deleted ${res.deletedCount} question(s) from ${stageLabel}`);
      await loadQuestions();
      await loadAll(true);
    } catch (err) {
      pushToast('danger', (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteSelectedQuestions = async () => {
    const ids = Array.from(selectedQuestionIds);
    if (ids.length === 0) return;
    const confirmed = window.confirm(
      `Delete ${ids.length} selected question(s) from the question bank?`,
    );
    if (!confirmed) return;
    setBusy(true);
    try {
      const res = await apiFetch<{ ok: boolean; deletedCount: number }>(
        '/admin/questions/bulk-delete',
        {
          method: 'POST',
          body: JSON.stringify({ questionIds: ids }),
        },
      );
      setSelectedQuestionIds(new Set());
      pushToast('success', `Deleted ${res.deletedCount} selected question(s)`);
      await loadQuestions();
      await loadAll(true);
    } catch (err) {
      pushToast('danger', (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleAdjustWallet = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/admin/wallets/adjust', {
        method: 'POST',
        body: JSON.stringify({
          teamId: adjustTeamId,
          amount: Number(adjustAmount),
          description: adjustReason,
          idempotencyKey: makeIdempotencyKey('adj'),
        }),
      });
      pushToast('success', 'Wallet adjustment recorded in ledger');
      await loadAll();
    } catch (err) {
      pushToast('danger', (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleAudioUpload = async (file: File | null) => {
    if (!file) return;
    setUploadingAudio(true);
    try {
      const res = await fetch(`${API_BASE}/admin/uploads/audio`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': file.type || 'application/octet-stream',
          'X-File-Name': file.name,
        },
        body: file,
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || 'Audio upload failed');
      }
      setQAudioUrl(json.audioUrl);
      setQAudioName(file.name);
      pushToast('success', `Uploaded audio: ${file.name}`);
    } catch (err) {
      pushToast('danger', (err as Error).message);
    } finally {
      setUploadingAudio(false);
    }
  };

  const resetQuestionForm = () => {
    setEditingQuestionId(null);
    setQText('');
    setQImageUrl('');
    setQAudioUrl('');
    setQAudioName('');
    setQOptions(['', '', '', '']);
    setQCorrectIdx(0);
    setQBlankAnswer('');
    setQDuration('');
  };

  const startEditQuestion = (q: AdminQuestionRow) => {
    const isFourOption = q.type === 'MCQ' || q.type === 'AUDIO_BASED' || q.type === 'IMAGE_BASED';
    const paddedOptions: [string, string, string, string] = [
      q.options[0] ?? '',
      q.options[1] ?? '',
      q.options[2] ?? '',
      q.options[3] ?? '',
    ];
    const matchedIdx = isFourOption
      ? paddedOptions.findIndex(
          (opt) => opt.trim().toLowerCase() === q.correctAnswer.trim().toLowerCase(),
        )
      : 0;

    setEditingQuestionId(q.id);
    setQStage(q.stage);
    setQType(q.type);
    setQMediaMode(q.mediaMode ?? 'TEXT');
    setQText(q.text);
    setQImageUrl(q.imageUrl ?? '');
    setQAudioUrl(q.audioUrl ?? '');
    setQAudioName(q.audioUrl ? q.audioUrl.split('/').pop() ?? '' : '');
    setQOptions(paddedOptions);
    setQCorrectIdx(matchedIdx >= 0 ? matchedIdx : 0);
    setQBlankAnswer(q.type === 'FILL_IN_BLANK' ? q.correctAnswer : '');
    setQDuration(q.durationSeconds ? String(q.durationSeconds) : '');
    setQIsPublished(q.isPublished !== false);
    questionFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSaveQuestion = async (e: FormEvent) => {
    e.preventDefault();
    if (!qStage) {
      pushToast('warning', 'Please allocate this question to a stage first.');
      return;
    }

    const isFourOption = qType === 'MCQ' || qType === 'AUDIO_BASED' || qType === 'IMAGE_BASED';
    const trimmedOpts = qOptions.map((o) => o.trim());

    if (isFourOption) {
      if (trimmedOpts.some((o) => !o)) {
        pushToast('warning', 'Please fill in all 4 options (A, B, C, D).');
        return;
      }
    } else if (!qBlankAnswer.trim()) {
      pushToast('warning', 'Please enter the single correct answer to match.');
      return;
    }

    const needsImage =
      qType === 'IMAGE_BASED' || (qType === 'FILL_IN_BLANK' && qMediaMode === 'IMAGE');
    const needsAudio =
      qType === 'AUDIO_BASED' || (qType === 'FILL_IN_BLANK' && qMediaMode === 'AUDIO');

    if (needsImage && !qImageUrl.trim()) {
      pushToast('warning', 'Please enter an image URL.');
      return;
    }
    if (needsAudio && !qAudioUrl.trim()) {
      pushToast('warning', 'Please upload an audio file.');
      return;
    }

    const correctAnswer = isFourOption ? trimmedOpts[qCorrectIdx] : qBlankAnswer.trim();

    setBusy(true);
    try {
      if (editingQuestionId) {
        await apiFetch(`/admin/questions/${editingQuestionId}`, {
          method: 'PATCH',
          body: JSON.stringify({
            stage: qStage,
            type: qType,
            mediaMode: qType === 'FILL_IN_BLANK' ? qMediaMode : undefined,
            text: qText.trim(),
            imageUrl: needsImage ? qImageUrl.trim() : '',
            audioUrl: needsAudio ? qAudioUrl.trim() : '',
            options: isFourOption ? trimmedOpts : [],
            correctAnswer,
            durationSeconds: qDuration.trim() ? Number(qDuration) : null,
            isPublished: qIsPublished,
          }),
        });
        resetQuestionForm();
        pushToast('success', 'Question updated');
      } else {
        await apiFetch('/admin/questions', {
          method: 'POST',
          body: JSON.stringify({
            stage: qStage,
            type: qType,
            mediaMode: qType === 'FILL_IN_BLANK' ? qMediaMode : undefined,
            text: qText.trim(),
            imageUrl: needsImage ? qImageUrl.trim() : undefined,
            audioUrl: needsAudio ? qAudioUrl.trim() : undefined,
            options: isFourOption ? trimmedOpts : [],
            correctAnswer,
            purchaseAmount: STAGE_CONFIG[qStage].defaultPurchaseAmount,
            durationSeconds: qDuration.trim() ? Number(qDuration) : undefined,
            isPublished: qIsPublished,
          }),
        });
        resetQuestionForm();
        pushToast(
          'success',
          `${QUESTION_TYPE_LABELS[qType]} added to ${STAGE_CONFIG[qStage].label} (${qIsPublished ? 'Published' : 'Draft — Unpublished'})`,
        );
      }
      await loadQuestions();
      await loadAll();
    } catch (err) {
      pushToast('danger', (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell
      title="IQ Arena — Admin Command"
      subtitle="Career Development Club • Multi-Room Control Center"
      background={tab === 'leaderboard' ? 'leaderboard' : 'default'}
      alignTop
      headerRight={
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="danger"
            size="sm"
            disabled={busy}
            onClick={handleResetGame}
            title="Reset all rooms, wallets, turns, and submissions back to initial pre-game state"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset Game
          </Button>
          <Button variant="secondary" size="sm" onClick={() => loadAll()}>
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </Button>
        </div>
      }
    >
      {/* Navigation Pills */}
      <div className="mb-4 flex flex-wrap gap-1.5">
        {[
          { id: 'overview', label: 'Overview', icon: LayoutDashboard },
          { id: 'rooms', label: 'Rooms & Sessions', icon: Shield },
          { id: 'handlers', label: 'Event Handlers', icon: UserCog },
          { id: 'teams', label: 'Teams & Wallets', icon: Users },
          { id: 'questions', label: 'Question Bank', icon: BookOpen },
          { id: 'leaderboard', label: 'Leaderboard', icon: Trophy },
          { id: 'logs', label: 'Audit & Export', icon: Activity },
        ].map((item) => (
          <Button
            key={item.id}
            size="sm"
            variant={tab === item.id ? 'primary' : 'secondary'}
            onClick={() => setTab(item.id as AdminTab)}
          >
            <item.icon className="h-3.5 w-3.5" />
            {item.label}
          </Button>
        ))}
      </div>

      {tab === 'overview' && overview && (
        <div className="my-auto w-full space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard
              label="Rooms"
              value={overview.stats.totalRooms}
              sub={`${overview.stats.runningRooms} running`}
              icon={<Shield className="h-5 w-5" />}
            />
            <StatCard
              label="Teams"
              value={overview.stats.totalTeams}
              sub={`${overview.stats.onlineTeams} live now`}
              icon={<Users className="h-5 w-5" />}
              accentClass="text-arena-success"
            />
            <StatCard
              label="Question Bank"
              value={overview.stats.totalQuestions}
              sub="Across 5 stages"
              icon={<BookOpen className="h-5 w-5" />}
              accentClass="text-arena-purple"
            />
            <StatCard
              label="Event Handlers"
              value={overview.stats.totalHandlers}
              sub="1 per arena room"
              icon={<Activity className="h-5 w-5" />}
              accentClass="text-arena-accent"
            />
          </div>

          <Panel title="Questions per Stage" subtitle="Master question bank distribution">
            <div className="grid gap-3 sm:grid-cols-5">
              {STAGES.map((stage) => (
                <div
                  key={stage}
                  className="rounded-2xl border border-white/75 bg-white/45 p-4 text-center backdrop-blur-sm shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_6px_16px_-10px_rgba(15,23,42,0.18)]"
                >
                  <p className="text-xs font-bold uppercase tracking-wider text-arena-muted">
                    {STAGE_CONFIG[stage].label}
                  </p>
                  <p className="mt-1 font-mono text-3xl font-bold text-arena-text">
                    {overview.questionsByStage[stage] ?? 0}
                  </p>
                  <p className="text-[11px] text-arena-muted">Target: 30</p>
                </div>
              ))}
            </div>
          </Panel>

          <Panel title="Overall Leaderboard (All Rooms)">
            <LeaderboardTable entries={leaderboard.slice(0, 10)} showRoom />
          </Panel>

          <Panel
            title="Emergency Game Reset"
            subtitle="Restores the database back to its exact initial pre-game state if anything goes wrong"
            className="border-rose-300/80"
            action={
              <Button variant="danger" size="sm" disabled={busy} onClick={handleResetGame}>
                <RotateCcw className="h-3.5 w-3.5" /> Reset Game
              </Button>
            }
          >
            <p className="text-xs font-medium leading-relaxed text-slate-700">
              Clears all gameplay history (answers, active turns, question claims, lifelines,
              submissions, and transactions), resets every team&apos;s wallet back to{' '}
              <span className="font-mono font-bold text-slate-900">
                {formatCredits(DEFAULT_GAME_RULES.defaultWalletBalance)}
              </span>
              , re-shuffles questions, and returns all teams to the Waiting Room. Your{' '}
              <strong>Rooms, Teams, Handlers, Admin account, and Question Bank</strong> remain
              untouched. Requires typing <span className="font-mono font-bold text-rose-700">RESET</span>.
            </p>
          </Panel>
        </div>
      )}

      {tab === 'rooms' && (
        <div className="space-y-6">
          <Panel title="Create Room" subtitle="Up to 5 independent arenas recommended">
            <form onSubmit={handleCreateRoom} className="flex flex-wrap gap-3">
              <input
                required
                value={newRoomName}
                onChange={(e) => setNewRoomName(e.target.value)}
                placeholder="Room name (e.g. Zeta Arena)"
                className="liquid-glass-input flex-1 min-w-[200px] rounded-2xl px-3.5 py-2 text-sm text-slate-900 outline-none"
              />
              <input
                required
                value={newRoomCode}
                onChange={(e) => setNewRoomCode(e.target.value.toUpperCase())}
                placeholder="Code (e.g. ROOM-Z)"
                className="liquid-glass-input w-40 rounded-2xl px-3.5 py-2 font-mono text-sm text-slate-900 outline-none"
              />
              <select
                value={newRoomHandlerId}
                onChange={(e) => setNewRoomHandlerId(e.target.value)}
                className="liquid-glass-input min-w-[190px] rounded-2xl px-3.5 py-2 text-sm text-slate-900 outline-none"
              >
                <option value="">Handler: Assign later</option>
                {handlers
                  .filter((h) => !h.assignedRoomId)
                  .map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.displayName} (@{h.username})
                    </option>
                  ))}
              </select>
              <Button type="submit" disabled={busy}>
                <Plus className="h-4 w-4" /> Create Room
              </Button>
            </form>
          </Panel>

          <div className="grid gap-4 lg:grid-cols-2">
            {rooms.map((r) => (
              <Panel
                key={r.id}
                title={r.name}
                subtitle={`Code: ${r.code} • Handler: ${r.assignedHandlerUsername ?? 'Unassigned'} • Teams: ${r.teamCount} (${r.onlineCount} online)`}
                action={
                  <Badge
                    tone={
                      r.status === 'RUNNING'
                        ? 'success'
                        : r.status === 'PAUSED'
                          ? 'warning'
                          : r.status === 'READY'
                            ? 'accent'
                            : 'neutral'
                    }
                  >
                    {r.status}
                  </Badge>
                }
              >
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={busy}
                    onClick={() => roomAction(r.id, 'prepare')}
                  >
                    Prepare Shuffle
                  </Button>
                  {r.status !== 'RUNNING' && (
                    <Button
                      size="sm"
                      variant="success"
                      disabled={busy}
                      onClick={() => roomAction(r.id, r.status === 'PAUSED' ? 'RESUME' : 'START')}
                    >
                      <Play className="h-3.5 w-3.5" />{' '}
                      {r.status === 'PAUSED'
                        ? 'Resume'
                        : r.status === 'COMPLETED'
                          ? 'Reopen'
                          : 'Start'}
                    </Button>
                  )}
                  {r.status === 'RUNNING' && (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busy}
                      onClick={() => roomAction(r.id, 'PAUSE')}
                    >
                      <Pause className="h-3.5 w-3.5" /> Pause
                    </Button>
                  )}
                  {r.activeSessionId && r.status !== 'COMPLETED' && (
                    <Button
                      size="sm"
                      variant="danger"
                      disabled={busy}
                      onClick={() => {
                        if (window.confirm(`End the game in ${r.name}? You can reopen it later if needed.`)) {
                          roomAction(r.id, 'END');
                        }
                      }}
                    >
                      <Square className="h-3.5 w-3.5" /> End
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={busy}
                    onClick={() => handleDeleteRoom(r)}
                    className="ml-auto border-rose-300/90 bg-rose-50/70 text-rose-700 hover:border-rose-500 hover:bg-rose-600 hover:text-white"
                    title={`Delete ${r.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </Button>
                </div>
                {r.activeSessionId && (
                  <div className="mt-3 flex flex-wrap gap-1.5 border-t border-arena-border pt-3">
                    {STAGES.map((stage) => (
                      <Button
                        key={stage}
                        size="sm"
                        variant={r.currentStage === stage ? 'primary' : 'ghost'}
                        disabled={busy}
                        onClick={() => roomAction(r.id, 'SET_STAGE', stage)}
                      >
                        {STAGE_CONFIG[stage].label}
                      </Button>
                    ))}
                  </div>
                )}
              </Panel>
            ))}
          </div>
        </div>
      )}

      {tab === 'handlers' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <Panel
              title="Add Event Handler"
              subtitle="Strictly 1 handler allowed per room"
            >
              <form onSubmit={handleCreateHandler} className="space-y-3">
                <input
                  value={newHandlerName}
                  onChange={(e) => setNewHandlerName(e.target.value)}
                  placeholder="Display Name (e.g. Room A Host)"
                  className="liquid-glass-input w-full rounded-2xl px-3.5 py-2 text-sm text-slate-900 outline-none"
                />
                <input
                  required
                  minLength={3}
                  value={newHandlerUser}
                  onChange={(e) => setNewHandlerUser(e.target.value)}
                  placeholder="Handler Login ID (e.g. handler6)"
                  autoComplete="off"
                  className="liquid-glass-input w-full rounded-2xl px-3.5 py-2 font-mono text-sm text-slate-900 outline-none"
                />
                <div className="relative">
                  <input
                    required
                    minLength={6}
                    type={showHandlerPass ? 'text' : 'password'}
                    value={newHandlerPass}
                    onChange={(e) => setNewHandlerPass(e.target.value)}
                    placeholder="Password (min 6 chars)"
                    autoComplete="new-password"
                    className="liquid-glass-input w-full rounded-2xl py-2 pl-3.5 pr-10 text-sm text-slate-900 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowHandlerPass((p) => !p)}
                    aria-label={showHandlerPass ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-600 transition hover:bg-white/60 hover:text-slate-950"
                  >
                    {showHandlerPass ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold uppercase tracking-[0.12em] text-slate-700">
                    Allocate Room (1 Handler / Room)
                  </label>
                  <select
                    value={newHandlerRoomId}
                    onChange={(e) => setNewHandlerRoomId(e.target.value)}
                    className="liquid-glass-input w-full rounded-2xl px-3.5 py-2 text-sm text-slate-900 outline-none"
                  >
                    <option value="">Unassigned (allocate later)</option>
                    {rooms.map((r) => {
                      const takenBy = handlers.find((h) => h.assignedRoomId === r.id);
                      return (
                        <option key={r.id} value={r.id} disabled={Boolean(takenBy)}>
                          {r.code} — {r.name}
                          {takenBy ? ` (Assigned to @${takenBy.username})` : ' (Available)'}
                        </option>
                      );
                    })}
                  </select>
                </div>
                <Button type="submit" className="w-full" disabled={busy}>
                  <Plus className="h-4 w-4" /> Create Handler
                </Button>
              </form>
            </Panel>
          </div>

          <div className="lg:col-span-7">
            <Panel
              title="Registered Event Handlers"
              subtitle={`${handlers.filter((h) => h.assignedRoomId).length} allocated • ${rooms.filter((r) => !handlers.some((h) => h.assignedRoomId === r.id)).length} room(s) unassigned`}
            >
              {handlers.length === 0 ? (
                <p className="py-6 text-center text-sm text-arena-muted">
                  No event handlers created yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {handlers.map((h) => (
                    <div
                      key={h.id}
                      className="rounded-2xl border border-white/75 bg-white/55 p-3.5 shadow-sm backdrop-blur-sm"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="truncate font-display text-base font-bold text-slate-900">
                              {h.displayName}
                            </p>
                            <Badge tone={h.assignedRoomId ? 'success' : 'warning'}>
                              {h.roomCode ?? 'Unassigned'}
                            </Badge>
                          </div>
                          <p className="font-mono text-xs text-slate-600">ID: {h.username}</p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            aria-label={`Assign room for ${h.username}`}
                            disabled={busy}
                            value={h.assignedRoomId ?? ''}
                            onChange={(e) => handleAssignHandlerRoom(h, e.target.value)}
                            className="liquid-glass-input rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-900 outline-none"
                          >
                            <option value="">Unassigned</option>
                            {rooms.map((r) => {
                              const takenByOther = handlers.find(
                                (other) => other.id !== h.id && other.assignedRoomId === r.id,
                              );
                              return (
                                <option
                                  key={r.id}
                                  value={r.id}
                                  disabled={Boolean(takenByOther)}
                                >
                                  {r.code} — {r.name}
                                  {takenByOther ? ` (@${takenByOther.username})` : ''}
                                </option>
                              );
                            })}
                          </select>

                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setResetPassHandlerId(
                                resetPassHandlerId === h.id ? null : h.id,
                              );
                              setResetPassValue('');
                            }}
                            title={`Reset password for ${h.username}`}
                            className="inline-flex items-center gap-1 rounded-xl border border-slate-300/90 bg-white/75 px-2.5 py-1.5 text-xs font-bold text-slate-800 transition hover:border-arena-primary hover:text-arena-primary disabled:opacity-50"
                          >
                            <KeyRound className="h-3.5 w-3.5" />
                            Password
                          </button>

                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDeleteHandler(h)}
                            title={`Delete ${h.username}`}
                            className="inline-flex items-center gap-1 rounded-xl border border-rose-200/90 bg-rose-50/75 px-2.5 py-1.5 text-xs font-bold text-rose-700 transition hover:border-rose-500 hover:bg-rose-600 hover:text-white disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                          </button>
                        </div>
                      </div>

                      {resetPassHandlerId === h.id && (
                        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-white/70 pt-3">
                          <input
                            type="text"
                            minLength={6}
                            value={resetPassValue}
                            onChange={(e) => setResetPassValue(e.target.value)}
                            placeholder="New password (min 6 chars)"
                            className="liquid-glass-input flex-1 min-w-[180px] rounded-xl px-3 py-1.5 text-xs text-slate-900 outline-none"
                          />
                          <Button
                            size="sm"
                            disabled={busy}
                            onClick={() => handleResetHandlerPassword(h)}
                          >
                            Save Password
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={busy}
                            onClick={() => {
                              setResetPassHandlerId(null);
                              setResetPassValue('');
                            }}
                          >
                            Cancel
                          </Button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </Panel>
          </div>
        </div>
      )}

      {tab === 'teams' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-6">
            <Panel title="Add Team Account">
              <form onSubmit={handleCreateTeam} className="space-y-3">
                <input
                  required
                  value={newTeamName}
                  onChange={(e) => setNewTeamName(e.target.value)}
                  placeholder="Team Display Name"
                  className="liquid-glass-input w-full rounded-2xl px-3.5 py-2 text-sm text-slate-900 outline-none"
                />
                <input
                  required
                  value={newTeamUser}
                  onChange={(e) => setNewTeamUser(e.target.value)}
                  placeholder="Login username"
                  className="liquid-glass-input w-full rounded-2xl px-3.5 py-2 text-sm text-slate-900 outline-none"
                />
                <input
                  required
                  value={newTeamPass}
                  onChange={(e) => setNewTeamPass(e.target.value)}
                  placeholder="Initial password"
                  className="liquid-glass-input w-full rounded-2xl px-3.5 py-2 text-sm text-slate-900 outline-none"
                />
                <select
                  value={newTeamRoom}
                  onChange={(e) => setNewTeamRoom(e.target.value)}
                  className="liquid-glass-input w-full rounded-2xl px-3.5 py-2 text-sm text-slate-900 outline-none"
                >
                  {rooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.code} — {r.name}
                    </option>
                  ))}
                </select>
                <div>
                  <input
                    value={newTeamLogo}
                    onChange={(e) => setNewTeamLogo(e.target.value)}
                    placeholder="Team Logo URL (e.g. /images/team-logo-example.jpg)"
                    className="liquid-glass-input w-full rounded-2xl px-3.5 py-2 text-sm text-slate-900 outline-none"
                  />
                </div>
                <div>
                  <input
                    value={newTeamBg}
                    onChange={(e) => setNewTeamBg(e.target.value)}
                    placeholder="Card Background Image URL (e.g. /images/team-bg-example.jpg)"
                    className="liquid-glass-input w-full rounded-2xl px-3.5 py-2 text-sm text-slate-900 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setNewTeamLogo('/images/team-logo-example.jpg');
                      setNewTeamBg('/images/team-bg-example.jpg');
                    }}
                    className="mt-1.5 text-[11px] font-semibold text-arena-primary hover:underline"
                  >
                    Use example logo &amp; background
                  </button>
                </div>
                {(newTeamLogo || newTeamBg || newTeamName) && (
                  <div
                    className="relative h-20 overflow-hidden rounded-xl border border-slate-300 bg-slate-900 bg-cover bg-center p-3 flex items-center gap-3"
                    style={newTeamBg ? { backgroundImage: `url("${newTeamBg}")` } : undefined}
                  >
                    <div className="absolute inset-0 bg-gradient-to-r from-slate-950/80 via-slate-950/55 to-slate-950/75" />
                    {newTeamLogo && (
                      <img
                        src={newTeamLogo}
                        alt="Team logo preview"
                        className="relative z-10 h-11 w-11 rounded-lg border border-white/40 bg-white/10 object-cover"
                      />
                    )}
                    <div className="relative z-10 min-w-0">
                      <p className="truncate font-display text-base font-extrabold text-white">
                        {newTeamName || 'Team Card Preview'}
                      </p>
                      <p className="font-mono text-[10px] text-white/80">
                        Live preview on Event Handler screen
                      </p>
                    </div>
                  </div>
                )}
                <Button type="submit" className="w-full" disabled={busy}>
                  <Plus className="h-4 w-4" /> Create Team
                </Button>
              </form>
            </Panel>

            <Panel title="Compensating Wallet Adjustment" subtitle="Appends immutable ADMIN_ADJUSTMENT entry">
              <form onSubmit={handleAdjustWallet} className="space-y-3">
                <select
                  value={adjustTeamId}
                  onChange={(e) => setAdjustTeamId(e.target.value)}
                  className="liquid-glass-input w-full rounded-2xl px-3.5 py-2 text-sm text-slate-900 outline-none"
                >
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.roomCode}) — {formatCredits(t.balance)}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  required
                  value={adjustAmount}
                  onChange={(e) => setAdjustAmount(Number(e.target.value))}
                  placeholder="Amount (+ or -)"
                  className="liquid-glass-input w-full rounded-2xl px-3.5 py-2 font-mono text-sm text-slate-900 outline-none"
                />
                <input
                  required
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  placeholder="Audit reason"
                  className="liquid-glass-input w-full rounded-2xl px-3.5 py-2 text-sm text-slate-900 outline-none"
                />
                <Button type="submit" variant="accent" className="w-full" disabled={busy}>
                  <Wallet className="h-4 w-4" /> Apply Adjustment
                </Button>
              </form>
            </Panel>
          </div>

          <div className="lg:col-span-7">
            <Panel title="All Registered Teams">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[460px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-white/65 text-xs font-bold uppercase tracking-[0.12em] text-slate-700">
                      <th className="py-2.5 pr-3">Team</th>
                      <th className="py-2.5 pr-3">Login</th>
                      <th className="py-2.5 pr-3">Room</th>
                      <th className="py-2.5 pr-3 text-right">Wallet</th>
                      <th className="py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/50">
                    {teams.map((t) => (
                      <tr key={t.id}>
                        <td className="py-2.5 pr-3">
                          <div className="flex items-center gap-2.5">
                            {t.logoUrl && (
                              <img
                                src={t.logoUrl}
                                alt={`${t.name} logo`}
                                className="h-7 w-7 rounded-lg border border-slate-300 object-cover shrink-0"
                              />
                            )}
                            <div>
                              <p className="font-bold text-arena-text">{t.name}</p>
                              {t.backgroundImageUrl && (
                                <p className="text-[10px] font-medium text-arena-muted">
                                  Custom card background
                                </p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-xs text-arena-muted">{t.username}</td>
                        <td className="py-2.5 pr-3">
                          <Badge tone="neutral">{t.roomCode}</Badge>
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono font-bold text-arena-accent">
                          {formatCredits(t.balance)}
                        </td>
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDeleteTeam(t)}
                            title={`Delete ${t.name}`}
                            aria-label={`Delete ${t.name}`}
                            className="inline-flex items-center gap-1 rounded-xl border border-rose-200/90 bg-rose-50/75 px-2.5 py-1 text-xs font-bold text-rose-700 transition hover:border-rose-500 hover:bg-rose-600 hover:text-white disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          </div>
        </div>
      )}

      {tab === 'questions' && (
        <div className="space-y-6">
          <div ref={questionFormRef} className="scroll-mt-24">
          <Panel
            title={editingQuestionId ? 'Edit Question' : 'Add Question'}
            subtitle={
              editingQuestionId
                ? 'Update the fields below and click Save Changes'
                : 'Step 1: Allocate to a stage • Step 2: Pick one of the 4 question types'
            }
          >
            <form onSubmit={handleSaveQuestion} className="space-y-5">
              {/* STEP 1: Required Stage Allocation */}
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-[0.14em] text-slate-700">
                  1. Allocate to Stage <span className="text-rose-600">*</span>
                </p>
                <div className="flex flex-wrap gap-2">
                  {STAGES.map((s) => {
                    const active = qStage === s;
                    return (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setQStage(s)}
                        className={`rounded-full border px-4 py-2 text-xs font-bold transition ${
                          active
                            ? 'border-arena-primary bg-arena-primary text-white shadow-md'
                            : 'border-white/80 bg-white/55 text-slate-800 hover:border-arena-primary hover:bg-white/85'
                        }`}
                      >
                        S{STAGE_CONFIG[s].order} — {STAGE_CONFIG[s].label}
                      </button>
                    );
                  })}
                </div>
                {!qStage && (
                  <p className="mt-1.5 text-xs font-semibold text-amber-800">
                    Choose a stage above to unlock and allocate this question.
                  </p>
                )}
              </div>

              {/* STEP 2: Strictly 4 Question Types */}
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-[0.14em] text-slate-700">
                  2. Question Type <span className="text-rose-600">*</span>
                </p>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {(
                    [
                      { id: 'MCQ', label: 'MCQ', desc: 'Prompt + 4 options', icon: ListChecks },
                      { id: 'AUDIO_BASED', label: 'Audio Based', desc: 'Audio file + 4 options', icon: Volume2 },
                      { id: 'IMAGE_BASED', label: 'Image Based', desc: 'Image URL + 4 options', icon: ImageIcon },
                      { id: 'FILL_IN_BLANK', label: 'Fill in the Blank', desc: 'Text / Image / Audio', icon: FileText },
                    ] as const
                  ).map((item) => {
                    const active = qType === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setQType(item.id)}
                        className={`flex flex-col items-start rounded-2xl border p-3.5 text-left transition ${
                          active
                            ? 'border-arena-primary bg-blue-50/90 text-slate-900 shadow-md ring-2 ring-arena-primary/25'
                            : 'border-white/80 bg-white/45 text-slate-700 hover:border-arena-primary/60 hover:bg-white/75'
                        }`}
                      >
                        <item.icon
                          className={`h-5 w-5 ${active ? 'text-arena-primary' : 'text-slate-600'}`}
                        />
                        <span className="mt-2 font-display text-sm font-bold text-slate-900">
                          {item.label}
                        </span>
                        <span className="text-[11px] font-medium text-slate-600">{item.desc}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Fill in the Blank Media Basis Selector */}
              {qType === 'FILL_IN_BLANK' && (
                <div>
                  <p className="mb-2 text-xs font-bold uppercase tracking-[0.14em] text-slate-700">
                    Fill in the Blank Based On <span className="text-rose-600">*</span>
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {FILL_IN_BLANK_MODES.map((mode) => {
                      const active = qMediaMode === mode;
                      const label =
                        mode === 'TEXT'
                          ? 'Text Based'
                          : mode === 'IMAGE'
                            ? 'Image Based'
                            : 'Audio Based';
                      const Icon =
                        mode === 'TEXT' ? FileText : mode === 'IMAGE' ? ImageIcon : Volume2;
                      return (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => setQMediaMode(mode)}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-1.5 text-xs font-bold transition ${
                            active
                              ? 'border-violet-600 bg-violet-600 text-white shadow-sm'
                              : 'border-white/80 bg-white/55 text-slate-800 hover:border-violet-500 hover:bg-white/85'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Question Prompt */}
              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-[0.12em] text-slate-700">
                  Question Prompt <span className="text-rose-600">*</span>
                </label>
                <textarea
                  required
                  value={qText}
                  onChange={(e) => setQText(e.target.value)}
                  rows={2}
                  placeholder={
                    qType === 'FILL_IN_BLANK'
                      ? 'Enter prompt with blank (e.g. HTTP status code for Not Found is ___.)'
                      : 'Enter the question prompt...'
                  }
                  className="liquid-glass-input w-full rounded-2xl px-3.5 py-2.5 text-sm font-medium text-slate-900 outline-none"
                />
              </div>

              {/* Audio Upload (Audio Based or Fill-in-Blank Audio) */}
              {(qType === 'AUDIO_BASED' || (qType === 'FILL_IN_BLANK' && qMediaMode === 'AUDIO')) && (
                <div className="space-y-3 rounded-2xl border border-white/80 bg-white/45 p-4 backdrop-blur-sm">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-[0.12em] text-slate-800">
                        Audio File Upload <span className="text-rose-600">*</span>
                      </p>
                      <p className="text-[11px] text-slate-600">
                        Accepts any audio file (MP3, WAV, OGG, M4A, AAC, FLAC, WEBM — up to 25 MB)
                      </p>
                    </div>
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-arena-primary bg-arena-primary px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-blue-800">
                      <Upload className="h-3.5 w-3.5" />
                      {uploadingAudio ? 'Uploading...' : qAudioUrl ? 'Replace Audio' : 'Choose Audio File'}
                      <input
                        type="file"
                        accept="audio/*"
                        className="sr-only"
                        disabled={uploadingAudio}
                        onChange={(e) => handleAudioUpload(e.target.files?.[0] ?? null)}
                      />
                    </label>
                  </div>
                  {qAudioUrl && (
                    <div className="space-y-1.5 pt-1">
                      <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Ready: {qAudioName || qAudioUrl}
                      </p>
                      <audio
                        controls
                        preload="metadata"
                        src={resolveMediaUrl(qAudioUrl)}
                        className="w-full h-10"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Image URL Input + Preview (Image Based or Fill-in-Blank Image) */}
              {(qType === 'IMAGE_BASED' || (qType === 'FILL_IN_BLANK' && qMediaMode === 'IMAGE')) && (
                <div className="space-y-3 rounded-2xl border border-white/80 bg-white/45 p-4 backdrop-blur-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="block text-xs font-bold uppercase tracking-[0.12em] text-slate-800">
                      Image URL / Google Drive Link <span className="text-rose-600">*</span>
                    </label>
                    {previewDriveFileId && (
                      <Badge tone="primary">Google Drive link detected</Badge>
                    )}
                  </div>
                  <input
                    type="text"
                    required
                    value={qImageUrl}
                    onChange={(e) => setQImageUrl(e.target.value)}
                    placeholder="Paste direct image URL, /images/..., or public Google Drive share link"
                    className="liquid-glass-input w-full rounded-2xl px-3.5 py-2 text-sm text-slate-900 outline-none"
                  />
                  {previewImageSrc ? (
                    <div className="space-y-2 overflow-hidden rounded-xl border border-white/80 bg-slate-900/5 p-3">
                      {imgPreviewStatus === 'loading' && (
                        <p className="text-center text-xs font-semibold text-slate-600">
                          Loading image preview...
                        </p>
                      )}
                      {imgPreviewStatus === 'error' ? (
                        <div className="rounded-xl border border-rose-200/90 bg-rose-50/90 px-3 py-2 text-xs font-semibold text-rose-800">
                          {previewDriveFileId
                            ? 'Could not load preview from Google Drive. Make sure sharing is set to "Anyone with the link" (Viewer) and the file is an image.'
                            : 'Could not load image preview from this URL. Make sure it points directly to an image (.jpg, .png, .webp, .gif) or a public Google Drive file.'}
                        </div>
                      ) : (
                        <img
                          key={previewImageSrc}
                          src={previewImageSrc}
                          alt="Question preview"
                          referrerPolicy="no-referrer"
                          onLoad={() => setImgPreviewStatus('loaded')}
                          onError={() => setImgPreviewStatus('error')}
                          className={`mx-auto max-h-48 rounded-lg object-contain ${
                            imgPreviewStatus === 'loading' ? 'opacity-0 h-0' : 'opacity-100'
                          }`}
                        />
                      )}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-slate-300 bg-white/40 px-3 py-5 text-center text-xs font-medium text-slate-600">
                      Live image preview will appear here after you paste an image URL or public Google Drive link.
                    </div>
                  )}
                </div>
              )}

              {/* 4 Options + Select Correct Radio (MCQ, Audio Based, Image Based) */}
              {(qType === 'MCQ' || qType === 'AUDIO_BASED' || qType === 'IMAGE_BASED') && (
                <div className="space-y-2.5">
                  <p className="text-xs font-bold uppercase tracking-[0.12em] text-slate-700">
                    Options (Select the 1 Correct Answer) <span className="text-rose-600">*</span>
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {([0, 1, 2, 3] as const).map((idx) => {
                      const letter = String.fromCharCode(65 + idx);
                      const isCorrect = qCorrectIdx === idx;
                      return (
                        <div
                          key={idx}
                          className={`flex items-center gap-2.5 rounded-2xl border p-2.5 transition ${
                            isCorrect
                              ? 'border-emerald-500 bg-emerald-50/75 ring-2 ring-emerald-300/60'
                              : 'border-white/80 bg-white/45'
                          }`}
                        >
                          <label
                            className="flex cursor-pointer items-center gap-1.5 shrink-0"
                            title={`Mark Option ${letter} as correct`}
                          >
                            <input
                              type="radio"
                              name="correctOption"
                              checked={isCorrect}
                              onChange={() => setQCorrectIdx(idx)}
                              className="h-4 w-4 accent-emerald-600"
                            />
                            <span
                              className={`flex h-7 w-7 items-center justify-center rounded-lg font-mono text-xs font-bold ${
                                isCorrect
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-slate-900 text-white'
                              }`}
                            >
                              {letter}
                            </span>
                          </label>
                          <input
                            type="text"
                            required
                            value={qOptions[idx]}
                            onChange={(e) => {
                              const next: [string, string, string, string] = [...qOptions] as [
                                string,
                                string,
                                string,
                                string,
                              ];
                              next[idx] = e.target.value;
                              setQOptions(next);
                            }}
                            placeholder={`Option ${letter}${isCorrect ? ' (Correct)' : ''}`}
                            className="liquid-glass-input flex-1 rounded-xl px-3 py-1.5 text-sm font-medium text-slate-900 outline-none"
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Single Matching Answer (Fill in the Blank) */}
              {qType === 'FILL_IN_BLANK' && (
                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-[0.12em] text-slate-700">
                    Correct Answer (Exact Match, Case-Insensitive) <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={qBlankAnswer}
                    onChange={(e) => setQBlankAnswer(e.target.value)}
                    placeholder="Single answer to match when team submits..."
                    className="liquid-glass-input w-full rounded-2xl px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none"
                  />
                </div>
              )}

              {/* Optional Timer Override + Submit */}
              <div className="flex flex-wrap items-end justify-between gap-4 border-t border-white/60 pt-4">
                <div className="w-48">
                  <label className="mb-1 block text-[11px] font-bold uppercase tracking-[0.12em] text-slate-700">
                    Custom Timer (Optional s)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={600}
                    value={qDuration}
                    onChange={(e) => setQDuration(e.target.value)}
                    placeholder={
                      qStage ? `${STAGE_CONFIG[qStage].defaultDurationSeconds}s default` : 'Stage default'
                    }
                    className="liquid-glass-input w-full rounded-2xl px-3 py-2 font-mono text-sm text-slate-900 outline-none"
                  />
                </div>
                <label className="flex cursor-pointer items-center gap-2 rounded-2xl border border-white/80 bg-white/55 px-4 py-2.5 text-xs font-bold text-slate-800 shadow-sm">
                  <input
                    type="checkbox"
                    checked={qIsPublished}
                    onChange={(e) => setQIsPublished(e.target.checked)}
                    className="h-4 w-4 accent-emerald-600"
                  />
                  <span>
                    {qIsPublished ? 'Publish to team pages now' : 'Save as Unpublished (Draft)'}
                  </span>
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {editingQuestionId && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="lg"
                      disabled={busy}
                      onClick={resetQuestionForm}
                    >
                      Cancel
                    </Button>
                  )}
                  <Button type="submit" size="lg" disabled={busy || uploadingAudio || !qStage}>
                    {editingQuestionId ? (
                      <>
                        <CheckCircle2 className="h-4 w-4" />
                        Save Changes
                      </>
                    ) : (
                      <>
                        <Plus className="h-4 w-4" />
                        {qStage
                          ? `Add to ${STAGE_CONFIG[qStage].label}`
                          : 'Select Stage to Add'}
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </form>
          </Panel>
          </div>

          <BulkQuestionImportPanel
            disabled={busy}
            onNotify={pushToast}
            onImported={async () => {
              await loadQuestions();
              await loadAll();
            }}
          />

          <Panel
            title={`Question Bank (${questions.length} shown)`}
            action={
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={typeFilter}
                  onChange={(e) => {
                    setTypeFilter(e.target.value);
                    setSelectedQuestionIds(new Set());
                  }}
                  className="liquid-glass-pill rounded-full px-3 py-1.5 text-xs font-bold text-slate-900 outline-none"
                >
                  <option value="">All 4 Types</option>
                  {QUESTION_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {QUESTION_TYPE_LABELS[t]}
                    </option>
                  ))}
                </select>
                <select
                  value={publishFilter}
                  onChange={(e) => {
                    setPublishFilter(e.target.value);
                    setSelectedQuestionIds(new Set());
                  }}
                  className="liquid-glass-pill rounded-full px-3 py-1.5 text-xs font-bold text-slate-900 outline-none"
                >
                  <option value="">All Statuses</option>
                  <option value="true">Published</option>
                  <option value="false">Unpublished</option>
                </select>
                <select
                  value={stageFilter}
                  onChange={(e) => {
                    setStageFilter(e.target.value);
                    setSelectedQuestionIds(new Set());
                  }}
                  className="liquid-glass-pill rounded-full px-3 py-1.5 text-xs font-bold text-slate-900 outline-none"
                >
                  <option value="">All Stages</option>
                  {STAGES.map((s) => (
                    <option key={s} value={s}>
                      {STAGE_CONFIG[s].label}
                    </option>
                  ))}
                </select>
              </div>
            }
          >
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/80 bg-white/45 p-3 backdrop-blur-sm">
              {/* Bulk Stage Actions: Publish / Unpublish / Delete */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-800">
                  Stage Actions:
                </span>
                <select
                  aria-label="Select stage for bulk action"
                  value={deleteStageTarget}
                  onChange={(e) => setDeleteStageTarget(e.target.value as Stage | '')}
                  className="liquid-glass-pill rounded-full px-3 py-1.5 text-xs font-bold text-slate-900 outline-none"
                >
                  <option value="">Choose stage...</option>
                  {STAGES.map((s) => (
                    <option key={s} value={s}>
                      {STAGE_CONFIG[s].label} ({overview?.questionsByStage[s] ?? 0})
                    </option>
                  ))}
                </select>
                <Button
                  size="sm"
                  variant="success"
                  disabled={
                    busy ||
                    !deleteStageTarget ||
                    (overview?.questionsByStage[deleteStageTarget] ?? 0) === 0
                  }
                  onClick={() => handleBulkPublish(true, 'stage')}
                >
                  <Eye className="h-3.5 w-3.5" />
                  Publish Stage
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={
                    busy ||
                    !deleteStageTarget ||
                    (overview?.questionsByStage[deleteStageTarget] ?? 0) === 0
                  }
                  onClick={() => handleBulkPublish(false, 'stage')}
                >
                  <EyeOff className="h-3.5 w-3.5" />
                  Unpublish Stage
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  disabled={
                    busy ||
                    !deleteStageTarget ||
                    (overview?.questionsByStage[deleteStageTarget] ?? 0) === 0
                  }
                  onClick={handleDeleteQuestionsByStage}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete Stage
                </Button>
              </div>

              {/* Checkbox Multi-Select controls */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const allShownSelected =
                      questions.length > 0 &&
                      questions.every((q) => selectedQuestionIds.has(q.id));
                    if (allShownSelected) {
                      setSelectedQuestionIds(new Set());
                    } else {
                      setSelectedQuestionIds(new Set(questions.map((q) => q.id)));
                    }
                  }}
                  className="rounded-full border border-white/80 bg-white/70 px-3 py-1.5 text-xs font-bold text-slate-800 shadow-sm transition hover:bg-white"
                >
                  {questions.length > 0 && questions.every((q) => selectedQuestionIds.has(q.id))
                    ? 'Clear Selection'
                    : 'Select All Shown'}
                </button>
                {selectedQuestionIds.size > 0 && (
                  <>
                    <Button
                      size="sm"
                      variant="success"
                      disabled={busy}
                      onClick={() => handleBulkPublish(true, 'selected')}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Publish ({selectedQuestionIds.size})
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busy}
                      onClick={() => handleBulkPublish(false, 'selected')}
                    >
                      <EyeOff className="h-3.5 w-3.5" />
                      Unpublish ({selectedQuestionIds.size})
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      disabled={busy}
                      onClick={handleDeleteSelectedQuestions}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete ({selectedQuestionIds.size})
                    </Button>
                  </>
                )}
              </div>
            </div>

            <div className="max-h-[440px] space-y-2.5 overflow-y-auto pr-1">
              {questions.map((q) => {
                const isSelected = selectedQuestionIds.has(q.id);
                const isEditing = editingQuestionId === q.id;
                return (
                <div
                  key={q.id}
                  className={`rounded-2xl border p-4 text-sm backdrop-blur-sm shadow-sm transition ${
                    isSelected
                      ? 'border-rose-400 bg-rose-50/75 ring-1 ring-rose-300'
                      : isEditing
                        ? 'border-arena-primary bg-blue-50/75 ring-1 ring-arena-primary/40'
                        : 'border-white/80 bg-white/60'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={(e) => {
                          setSelectedQuestionIds((prev) => {
                            const next = new Set(prev);
                            if (e.target.checked) next.add(q.id);
                            else next.delete(q.id);
                            return next;
                          });
                        }}
                        aria-label={`Select question ${q.text.slice(0, 40)}`}
                        className="h-4 w-4 cursor-pointer accent-rose-600"
                      />
                      <Badge tone="accent">{STAGE_CONFIG[q.stage].label}</Badge>
                      <Badge tone="primary">{QUESTION_TYPE_LABELS[q.type]}</Badge>
                      {q.type === 'FILL_IN_BLANK' && q.mediaMode && (
                        <Badge tone="purple">{q.mediaMode}</Badge>
                      )}
                      {q.durationSeconds && (
                        <span className="font-mono text-xs font-semibold text-amber-800">
                          {q.durationSeconds}s
                        </span>
                      )}
                      {q.isPublished === false ? (
                        <Badge tone="warning">
                          <EyeOff className="h-3 w-3" /> Unpublished
                        </Badge>
                      ) : (
                        <Badge tone="success">
                          <Eye className="h-3 w-3" /> Published
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => startEditQuestion(q)}
                        title="Edit question"
                        aria-label="Edit question"
                        className="inline-flex items-center gap-1 rounded-xl border border-blue-200/90 bg-blue-50/80 px-2.5 py-1 text-xs font-bold text-blue-800 transition hover:border-arena-primary hover:bg-arena-primary hover:text-white disabled:opacity-50"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleTogglePublishQuestion(q)}
                        title={q.isPublished === false ? 'Publish to team pages' : 'Hide from team pages'}
                        className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-bold transition disabled:opacity-50 ${
                          q.isPublished === false
                            ? 'border-emerald-300 bg-emerald-50/90 text-emerald-800 hover:border-emerald-600 hover:bg-emerald-600 hover:text-white'
                            : 'border-amber-300 bg-amber-50/90 text-amber-900 hover:border-amber-500 hover:bg-amber-500 hover:text-white'
                        }`}
                      >
                        {q.isPublished === false ? (
                          <>
                            <Eye className="h-3.5 w-3.5" /> Publish
                          </>
                        ) : (
                          <>
                            <EyeOff className="h-3.5 w-3.5" /> Unpublish
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleDeleteQuestion(q)}
                        title="Delete question"
                        aria-label="Delete question"
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-200/90 bg-rose-50/80 px-2.5 py-1 text-xs font-bold text-rose-700 transition hover:border-rose-500 hover:bg-rose-600 hover:text-white disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    </div>
                  </div>
                  <p className="mt-2 font-bold text-slate-900">{q.text}</p>
                  {q.imageUrl && (
                    <img
                      src={resolveImageUrl(q.imageUrl)}
                      alt="Question visual"
                      referrerPolicy="no-referrer"
                      className="mt-2 max-h-36 rounded-xl border border-white/80 object-contain"
                    />
                  )}
                  {q.audioUrl && (
                    <audio
                      controls
                      preload="metadata"
                      src={resolveMediaUrl(q.audioUrl)}
                      className="mt-2 h-9 w-full max-w-md"
                    />
                  )}
                  {q.options.length > 0 ? (
                    <div className="mt-2.5 grid gap-1.5 sm:grid-cols-2">
                      {q.options.map((opt, idx) => {
                        const isAns = opt.trim().toLowerCase() === q.correctAnswer.trim().toLowerCase();
                        return (
                          <div
                            key={`${q.id}-${idx}`}
                            className={`rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                              isAns
                                ? 'border-emerald-400 bg-emerald-50 text-emerald-900'
                                : 'border-white/70 bg-white/50 text-slate-700'
                            }`}
                          >
                            <span className="mr-1.5 font-mono font-bold">
                              {String.fromCharCode(65 + idx)}.
                            </span>
                            {opt}
                            {isAns && <span className="ml-1.5 font-bold">✓</span>}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="mt-2 text-xs font-bold text-emerald-800">
                      Answer: <span className="font-mono">{q.correctAnswer}</span>
                    </p>
                  )}
                </div>
                );
              })}
            </div>
          </Panel>
        </div>
      )}

      {tab === 'leaderboard' && (
        <div className="my-auto w-full space-y-2.5">
          <div className="text-center">
            <h2 className="font-display text-xl font-extrabold tracking-tight text-slate-900 drop-shadow-[0_2px_0_rgba(255,253,249,0.9)]">
              Top 10 Leaderboard
            </h2>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-700">
              All Rooms • Coins ↓ • Lifelines ↑ • Wrong ↑
            </p>
          </div>
          <LeaderboardTable entries={leaderboard} showRoom />
        </div>
      )}

      {tab === 'logs' && (
        <div className="space-y-6">
          <Panel title="CSV Reports Export" subtitle="Download event data for verification and archiving">
            <div className="flex flex-wrap gap-3">
              {(['teams', 'answers', 'transactions'] as const).map((type) => (
                <a
                  key={type}
                  href={getExportUrl(type)}
                  className="inline-flex items-center gap-2 rounded-full border-[1.5px] border-arena-border bg-white px-4 py-2 text-sm font-semibold text-arena-text shadow-sm hover:border-arena-primary hover:text-arena-primary"
                >
                  <Download className="h-4 w-4 text-arena-accent" />
                  Export {type}.csv
                </a>
              ))}
            </div>
          </Panel>

          <Panel title="Recent Audit Log">
            <div className="max-h-96 space-y-2 overflow-y-auto pr-1 text-xs">
              {logs.map((l) => (
                <div
                  key={l.id}
                  className="flex items-center justify-between rounded-2xl border border-arena-border/70 bg-white px-3.5 py-2.5 shadow-sm"
                >
                  <div className="flex items-center gap-2">
                    <Badge tone="neutral">{l.actorRole}</Badge>
                    <span className="font-bold text-arena-text">{l.actorUsername}</span>
                    <span className="font-mono font-semibold text-arena-primary">{l.action}</span>
                  </div>
                  <span className="font-mono text-arena-muted">
                    {new Date(l.createdAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </Panel>
        </div>
      )}
    </AppShell>
  );
}
