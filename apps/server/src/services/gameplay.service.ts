import {
  DEFAULT_GAME_RULES,
  calculateCorrectPayout,
  calculateSettlementReturn,
  evaluateAnswer,
  getCorrectOptionLetter,
  getStageStakeRange,
  isValidPurchaseAmount,
  resolveQuestionDuration,
  selectFiftyFiftyRemovals,
  type ActiveAttemptDTO,
  type AnswerRevealedDTO,
  type HandlerAttemptDTO,
  type HandlerRoomDTO,
  type LifelineType,
  type RoomActiveTurnDTO,
  type RoomSpectatorAttemptDTO,
  type TeamQuestionCardDTO,
  type TeamStateDTO,
} from '@cdc/shared';
import { runInTransaction } from '../config/db.js';
import { AppError } from '../middleware/error.js';
import {
  AnswerModel,
  GameSessionModel,
  LifelineUsageModel,
  QuestionModel,
  QuestionPurchaseModel,
  RoomModel,
  RoomQuestionModel,
  TeamModel,
  UserModel,
  WalletModel,
  type IQuestion,
  type IQuestionPurchase,
} from '../models/index.js';
import { logAudit } from './audit.service.js';
import { getLeaderboard } from './leaderboard.service.js';
import { applyWalletMutation, ensureWallet } from './wallet.service.js';

function buildActiveAttemptDTO(
  attempt: IQuestionPurchase,
  question: IQuestion,
  includePrivateResult = false,
): ActiveAttemptDTO {
  const usedFiftyFifty = attempt.lifelinesUsed.includes('FIFTY_FIFTY');
  const payout = calculateCorrectPayout({
    purchaseAmount: attempt.purchaseAmount,
    usedFiftyFifty,
    extraTimeSeconds: attempt.extraTimeSeconds,
  });

  const isSettled =
    attempt.status === 'ANSWERED_CORRECT' ||
    attempt.status === 'ANSWERED_WRONG' ||
    attempt.status === 'SKIPPED' ||
    attempt.status === 'EXPIRED';

  return {
    id: attempt._id.toString(),
    questionId: question._id.toString(),
    stage: attempt.stage,
    purchaseAmount: attempt.purchaseAmount,
    status: attempt.status,
    startedAt: attempt.startedAt.toISOString(),
    deadlineAt: attempt.deadlineAt.toISOString(),
    durationSeconds: attempt.durationSeconds,
    extraTimeSeconds: attempt.extraTimeSeconds,
    removedOptions: attempt.removedOptions,
    lifelinesUsed: attempt.lifelinesUsed,
    potentialReturn: payout.potentialReturn,
    potentialProfit: payout.potentialProfit,
    question: {
      id: question._id.toString(),
      stage: question.stage,
      type: question.type,
      mediaMode: question.mediaMode,
      text: question.text,
      imageUrl: question.imageUrl,
      audioUrl: question.audioUrl,
      // Preserve option order; removed options are identified in attempt.removedOptions so UI can dim/disable them without shifting letters
      options: question.options,
      purchaseAmount: question.purchaseAmount,
      lifelines: {
        fiftyFifty:
          question.lifelines.fiftyFifty &&
          (question.type === 'MCQ' ||
            question.type === 'AUDIO_BASED' ||
            question.type === 'IMAGE_BASED') &&
          question.options.length === 4,
        extraTime: question.lifelines.extraTime,
        skip: question.lifelines.skip,
      },
    },
    submittedAnswer: attempt.answer ?? undefined,
    result:
      isSettled && includePrivateResult
        ? {
            isCorrect: attempt.isCorrect ?? undefined,
            returnAmount: attempt.returnAmount,
            netChange: attempt.netChange,
            explanation: question.explanation || undefined,
            correctAnswer: question.correctAnswer,
            settledAt: attempt.settledAt?.toISOString(),
          }
        : undefined,
  };
}

export async function getTeamState(teamId: string): Promise<TeamStateDTO> {
  const team = await TeamModel.findById(teamId);
  if (!team) throw new AppError(404, 'Team not found', 'TEAM_NOT_FOUND');

  const room = await RoomModel.findById(team.roomId);
  if (!room) throw new AppError(404, 'Assigned room not found', 'ROOM_NOT_FOUND');

  const session = room.activeGameSessionId
    ? await GameSessionModel.findById(room.activeGameSessionId)
    : null;

  if (!session) {
    return {
      serverTime: new Date().toISOString(),
      room: {
        id: room._id.toString(),
        name: room.name,
        code: room.code,
        status: room.status,
        allowHandlerPause: room.allowHandlerPause,
      },
      session: null,
      team: {
        id: team._id.toString(),
        name: team.name,
        members: team.members,
        logoUrl: team.logoUrl,
        backgroundImageUrl: team.backgroundImageUrl,
      },
      wallet: {
        balance: team.initialBalanceOverride ?? room.defaultWalletBalance,
        version: 0,
      },
      questions: [],
      activeAttempt: null,
      roomActiveAttempt: null,
      roomActiveTurn: null,
      usedLifelinesInStage: [],
      lifelineUsedInCurrentStage: false,
      stageSummary: { attempted: 0, correct: 0, wrong: 0, skipped: 0, expired: 0, pending: 0 },
    };
  }

  const wallet = await ensureWallet({
    teamId: team._id,
    roomId: room._id,
    sessionId: session._id,
    initialBalance: team.initialBalanceOverride ?? room.defaultWalletBalance,
  });

  // Self-heal: ensure ALL active published questions for this stage appear in roomQuestions
  // without reshuffling existing questions (appends newly added questions at the end).
  let roomQuestions = await RoomQuestionModel.find({
    sessionId: session._id,
    stage: session.currentStage,
  })
    .sort({ order: 1 })
    .lean();

  // Explicitly EXCLUDE answer fields on team-facing query and only show PUBLISHED active questions!
  const activeStageQuestions = await QuestionModel.find({
    stage: session.currentStage,
    isActive: true,
    isPublished: { $ne: false },
  })
    .select('stage type purchaseAmount durationSeconds')
    .sort({ createdAt: 1 })
    .lean();

  const existingIds = new Set(roomQuestions.map((rq) => rq.questionId.toString()));
  const missingQuestions = activeStageQuestions.filter((q) => !existingIds.has(q._id.toString()));
  if (missingQuestions.length > 0) {
    let nextOrder = roomQuestions.length > 0 ? roomQuestions[roomQuestions.length - 1].order + 1 : 1;
    const ops = missingQuestions.map((q) => ({
      updateOne: {
        filter: { sessionId: session._id, questionId: q._id },
        update: {
          $setOnInsert: {
            sessionId: session._id,
            roomId: room._id,
            questionId: q._id,
            stage: session.currentStage,
            order: nextOrder++,
          },
        },
        upsert: true,
      },
    }));
    await RoomQuestionModel.bulkWrite(ops, { ordered: false });
    roomQuestions = await RoomQuestionModel.find({
      sessionId: session._id,
      stage: session.currentStage,
    })
      .sort({ order: 1 })
      .lean();
  }

  const questionMap = new Map(activeStageQuestions.map((q) => [q._id.toString(), q]));

  // Room-wide attempts for the current stage: once ANY team claims a question, it locks for the whole room
  const roomStageAttempts = await QuestionPurchaseModel.find({
    sessionId: session._id,
    stage: session.currentStage,
  }).lean();
  const attemptByQuestion = new Map(roomStageAttempts.map((a) => [a.questionId.toString(), a]));
  const roomTeamIds = Array.from(new Set(roomStageAttempts.map((a) => a.teamId.toString())));
  const roomTeams = roomTeamIds.length
    ? await TeamModel.find({ _id: { $in: roomTeamIds } }).select('name').lean()
    : [];
  const teamNameMap = new Map(roomTeams.map((t) => [t._id.toString(), t.name]));

  const stageAttempts = roomStageAttempts.filter((a) => a.teamId.toString() === team._id.toString());

  const questionCards: TeamQuestionCardDTO[] = roomQuestions
    .map((rq) => {
      const q = questionMap.get(rq.questionId.toString());
      if (!q) return null;
      const att = attemptByQuestion.get(rq.questionId.toString());
      const range = getStageStakeRange(rq.stage);
      const isMine = att ? att.teamId.toString() === team._id.toString() : false;
      return {
        questionId: q._id.toString(),
        order: rq.order,
        stage: rq.stage,
        type: q.type,
        purchaseAmount: q.purchaseAmount,
        minPurchaseAmount: range.min,
        maxPurchaseAmount: range.max,
        durationSeconds: resolveQuestionDuration(rq.stage, q.durationSeconds),
        status: att ? att.status : 'AVAILABLE',
        attemptId: isMine ? att?._id.toString() : undefined,
        claimedByTeamId: att?.teamId.toString(),
        claimedByTeamName: att ? teamNameMap.get(att.teamId.toString()) : undefined,
        netChange:
          isMine && att && att.status !== 'ACTIVE' && att.status !== 'PENDING_REVIEW'
            ? att.netChange
            : undefined,
      } satisfies TeamQuestionCardDTO;
    })
    .filter((c): c is NonNullable<typeof c> => Boolean(c));

  const activeAttemptDoc = await QuestionPurchaseModel.findOne({
    sessionId: session._id,
    teamId: team._id,
    status: { $in: ['ACTIVE', 'PENDING_REVIEW'] },
  });

  let activeAttempt: ActiveAttemptDTO | null = null;
  if (activeAttemptDoc) {
    // Load WITHOUT correctAnswer/acceptedAnswers/explanation
    const activeQuestion = await QuestionModel.findById(activeAttemptDoc.questionId);
    if (activeQuestion) {
      activeAttempt = buildActiveAttemptDTO(activeAttemptDoc, activeQuestion, false);
    }
  }

  // Room-wide single-team turn metadata + live revealed question (never leaks answer key!)
  let roomActiveTurn: RoomActiveTurnDTO | null = null;
  let roomActiveAttempt: RoomSpectatorAttemptDTO | null = null;
  const roomActiveAttemptDoc = await QuestionPurchaseModel.findOne({
    sessionId: session._id,
    roomId: room._id,
    status: 'ACTIVE',
  }).lean();
  if (roomActiveAttemptDoc) {
    const turnTeam = await TeamModel.findById(roomActiveAttemptDoc.teamId).select('name').lean();
    const teamName = turnTeam?.name ?? 'Another team';
    roomActiveTurn = {
      teamId: roomActiveAttemptDoc.teamId.toString(),
      teamName,
      stage: roomActiveAttemptDoc.stage,
      phase: 'ANSWERING',
      deadlineAt: roomActiveAttemptDoc.deadlineAt.toISOString(),
      durationSeconds: roomActiveAttemptDoc.durationSeconds,
    };

    // Reveal the active question (text + options only, zero answer keys!) to other teams in the same room
    if (roomActiveAttemptDoc.teamId.toString() !== team._id.toString()) {
      const rq = roomQuestions.find(
        (item) => item.questionId.toString() === roomActiveAttemptDoc.questionId.toString(),
      );
      const spectatedQ = await QuestionModel.findById(roomActiveAttemptDoc.questionId).lean();
      if (spectatedQ) {
        roomActiveAttempt = {
          attemptId: roomActiveAttemptDoc._id.toString(),
          questionId: spectatedQ._id.toString(),
          order: rq?.order,
          teamId: roomActiveAttemptDoc.teamId.toString(),
          teamName,
          stage: roomActiveAttemptDoc.stage,
          purchaseAmount: roomActiveAttemptDoc.purchaseAmount,
          deadlineAt: roomActiveAttemptDoc.deadlineAt.toISOString(),
          durationSeconds: roomActiveAttemptDoc.durationSeconds,
          removedOptions: roomActiveAttemptDoc.removedOptions ?? [],
          question: {
            id: spectatedQ._id.toString(),
            stage: spectatedQ.stage,
            type: spectatedQ.type,
            mediaMode: spectatedQ.mediaMode,
            text: spectatedQ.text,
            imageUrl: spectatedQ.imageUrl,
            audioUrl: spectatedQ.audioUrl,
            options: spectatedQ.options ?? [],
            purchaseAmount: spectatedQ.purchaseAmount,
            lifelines: spectatedQ.lifelines,
          },
        };
      }
    }
  } else if (session.selectedTeamId) {
    const selectedTeam = await TeamModel.findById(session.selectedTeamId).select('name').lean();
    if (selectedTeam) {
      roomActiveTurn = {
        teamId: selectedTeam._id.toString(),
        teamName: selectedTeam.name,
        stage: session.currentStage,
        phase: 'SELECTED',
      };
    }
  }

  // Return ALL lifelines used by this team across the ENTIRE game session (each usable once across all rounds)
  const usedLifelines = await LifelineUsageModel.find({
    sessionId: session._id,
    teamId: team._id,
  })
    .select('type stage')
    .lean();
  const lifelineUsedInCurrentStage = usedLifelines.some((u) => u.stage === session.currentStage);

  const stageSummary = {
    attempted: stageAttempts.length,
    correct: stageAttempts.filter((a) => a.status === 'ANSWERED_CORRECT').length,
    wrong: stageAttempts.filter((a) => a.status === 'ANSWERED_WRONG').length,
    skipped: stageAttempts.filter((a) => a.status === 'SKIPPED').length,
    expired: stageAttempts.filter((a) => a.status === 'EXPIRED').length,
    pending: stageAttempts.filter((a) => a.status === 'PENDING_REVIEW').length,
  };

  return {
    serverTime: new Date().toISOString(),
    room: {
      id: room._id.toString(),
      name: room.name,
      code: room.code,
      status: room.status,
      allowHandlerPause: room.allowHandlerPause,
    },
    session: {
      id: session._id.toString(),
      status: session.status,
      currentStage: session.currentStage,
      isPaused: session.status === 'PAUSED',
      pausedAt: session.pausedAt ? session.pausedAt.toISOString() : null,
    },
    team: {
      id: team._id.toString(),
      name: team.name,
      members: team.members,
      logoUrl: team.logoUrl,
      backgroundImageUrl: team.backgroundImageUrl,
    },
    wallet: {
      balance: wallet.balance,
      version: wallet.version,
    },
    questions: questionCards,
    activeAttempt,
    roomActiveAttempt,
    roomActiveTurn,
    usedLifelinesInStage: usedLifelines.map((u) => u.type as LifelineType),
    lifelineUsedInCurrentStage,
    stageSummary,
  };
}

export async function getHandlerRoomState(
  roomId: string,
  onlineTeamIds: Set<string>,
  includeAnswerKey = false,
): Promise<HandlerRoomDTO> {
  const room = await RoomModel.findById(roomId).lean();
  if (!room) throw new AppError(404, 'Room not found', 'ROOM_NOT_FOUND');

  const handler = room.assignedHandlerId
    ? await UserModel.findById(room.assignedHandlerId).select('username').lean()
    : null;

  const session = room.activeGameSessionId
    ? await GameSessionModel.findById(room.activeGameSessionId).lean()
    : null;

  const [stageTotalQuestions, stageClaimedQuestions] = session
    ? await Promise.all([
        RoomQuestionModel.countDocuments({
          sessionId: session._id,
          stage: session.currentStage,
        }),
        QuestionPurchaseModel.countDocuments({
          sessionId: session._id,
          stage: session.currentStage,
        }),
      ])
    : [0, 0];
  const stageQuestionStats = {
    total: stageTotalQuestions,
    claimed: stageClaimedQuestions,
    remaining: Math.max(0, stageTotalQuestions - stageClaimedQuestions),
  };

  const teams = await TeamModel.find({ roomId: room._id, isActive: true }).lean();
  const teamUsers = await UserModel.find({ _id: { $in: teams.map((t) => t.userId) } })
    .select('username')
    .lean();
  const userById = new Map(teamUsers.map((u) => [u._id.toString(), u.username]));
  const teamById = new Map(teams.map((t) => [t._id.toString(), t]));

  const wallets = session
    ? await WalletModel.find({ sessionId: session._id }).lean()
    : [];
  const walletByTeam = new Map(wallets.map((w) => [w.teamId.toString(), w.balance]));

  const allAttempts = session
    ? await QuestionPurchaseModel.find({ sessionId: session._id })
        .sort({ createdAt: -1 })
        .limit(100)
        .lean()
    : [];

  const isSettledStatus = (status: string) =>
    status === 'ANSWERED_CORRECT' ||
    status === 'ANSWERED_WRONG' ||
    status === 'SKIPPED' ||
    status === 'EXPIRED';

  const questionIds = Array.from(new Set(allAttempts.map((a) => a.questionId.toString())));
  const settledQuestionIds = includeAnswerKey
    ? questionIds
    : Array.from(
        new Set(
          allAttempts
            .filter((a) => isSettledStatus(a.status))
            .map((a) => a.questionId.toString()),
        ),
      );
  const unsettledQuestionIds = includeAnswerKey
    ? []
    : questionIds.filter((id) => !settledQuestionIds.includes(id));

  // Strictly project out correctAnswer for ACTIVE / PENDING_REVIEW questions on Handler views
  const [settledQuestions, unsettledQuestions] = await Promise.all([
    settledQuestionIds.length
      ? QuestionModel.find({ _id: { $in: settledQuestionIds } })
          .select('+correctAnswer text type mediaMode imageUrl audioUrl stage options')
          .lean()
      : [],
    unsettledQuestionIds.length
      ? QuestionModel.find({ _id: { $in: unsettledQuestionIds } })
          .select('text type mediaMode imageUrl audioUrl stage options')
          .lean()
      : [],
  ]);
  const questionMap = new Map(
    [...settledQuestions, ...unsettledQuestions].map((q) => [q._id.toString(), q]),
  );

  const mapAttempt = (att: (typeof allAttempts)[number]): HandlerAttemptDTO => {
    const q = questionMap.get(att.questionId.toString());
    const t = teamById.get(att.teamId.toString());
    const payout = calculateCorrectPayout({
      purchaseAmount: att.purchaseAmount,
      usedFiftyFifty: att.lifelinesUsed.includes('FIFTY_FIFTY'),
      extraTimeSeconds: att.extraTimeSeconds,
    });
    const revealAnswer = includeAnswerKey || isSettledStatus(att.status);
    const correctAnswer = revealAnswer ? q?.correctAnswer : undefined;
    return {
      id: att._id.toString(),
      teamId: att.teamId.toString(),
      teamName: t?.name ?? 'Unknown Team',
      questionId: att.questionId.toString(),
      questionText: q?.text ?? 'Question',
      questionType: q?.type ?? 'MCQ',
      mediaMode: q?.mediaMode,
      imageUrl: q?.imageUrl,
      audioUrl: q?.audioUrl,
      options: q?.options ?? [],
      removedOptions: att.removedOptions ?? [],
      stage: att.stage,
      purchaseAmount: att.purchaseAmount,
      status: att.status,
      startedAt: att.startedAt.toISOString(),
      deadlineAt: att.deadlineAt.toISOString(),
      durationSeconds: att.durationSeconds,
      extraTimeSeconds: att.extraTimeSeconds,
      lifelinesUsed: att.lifelinesUsed,
      potentialReturn: payout.potentialReturn,
      submittedAnswer: att.answer ?? undefined,
      // Answer key is exposed to Event Handlers ONLY after an attempt is settled
      correctOption:
        correctAnswer && q?.options ? getCorrectOptionLetter(q.options, correctAnswer) : undefined,
      correctAnswer,
      returnAmount: att.returnAmount,
      netChange: att.netChange,
      settledAt: att.settledAt?.toISOString(),
    };
  };

  const activeAttemptTeamIds = new Set(
    allAttempts.filter((a) => a.status === 'ACTIVE').map((a) => a.teamId.toString()),
  );

  // Global Top 10 teams across ALL rooms ranked by balance DESC, lifelinesUsed ASC, wrong ASC
  const leaderboard = await getLeaderboard({ onlineTeamIds, limit: 10 });

  return {
    serverTime: new Date().toISOString(),
    room: {
      id: room._id.toString(),
      name: room.name,
      code: room.code,
      status: room.status,
      assignedHandlerId: room.assignedHandlerId?.toString() ?? null,
      assignedHandlerUsername: handler?.username ?? null,
      defaultWalletBalance: room.defaultWalletBalance,
      allowHandlerPause: room.allowHandlerPause,
      teamCount: teams.length,
      activeSessionId: session?._id.toString() ?? null,
      currentStage: session?.currentStage ?? null,
      createdAt: room.createdAt.toISOString(),
    },
    session: session
      ? {
          id: session._id.toString(),
          status: session.status,
          currentStage: session.currentStage,
          isPaused: session.status === 'PAUSED',
          pausedAt: session.pausedAt ? session.pausedAt.toISOString() : null,
          startedAt: session.startedAt ? session.startedAt.toISOString() : null,
          completedAt: session.completedAt ? session.completedAt.toISOString() : null,
          selectedTeamId: session.selectedTeamId ? session.selectedTeamId.toString() : null,
          turnVersion: session.turnVersion ?? 0,
        }
      : null,
    stageQuestionStats,
    teams: teams.map((t) => ({
      id: t._id.toString(),
      name: t.name,
      username: userById.get(t.userId.toString()) ?? '',
      balance: walletByTeam.get(t._id.toString()) ?? t.initialBalanceOverride ?? room.defaultWalletBalance,
      logoUrl: t.logoUrl,
      backgroundImageUrl: t.backgroundImageUrl,
      isOnline: onlineTeamIds.has(t._id.toString()),
      hasActiveAttempt: activeAttemptTeamIds.has(t._id.toString()),
    })),
    activeAttempts: allAttempts.filter((a) => a.status === 'ACTIVE').map(mapAttempt),
    pendingReviews: allAttempts.filter((a) => a.status === 'PENDING_REVIEW').map(mapAttempt),
    recentAttempts: allAttempts.slice(0, 25).map(mapAttempt),
    leaderboard,
  };
}

export async function purchaseQuestion(params: {
  teamId: string;
  questionId: string;
  purchaseAmount: number;
  idempotencyKey: string;
  actorUsername: string;
}): Promise<{
  roomId: string;
  attempt: ActiveAttemptDTO;
  handlerAttempt: HandlerAttemptDTO;
  roomActiveTurn: RoomActiveTurnDTO;
  walletBalance: number;
  serverTime: string;
  duplicate: boolean;
}> {
  const result = await runInTransaction(async (mongoSession) => {
    const team = await TeamModel.findById(params.teamId).session(mongoSession);
    if (!team || !team.isActive) throw new AppError(404, 'Team not found', 'TEAM_NOT_FOUND');

    const room = await RoomModel.findById(team.roomId).session(mongoSession);
    if (!room || !room.activeGameSessionId) {
      throw new AppError(400, 'Room game session is not active', 'NO_SESSION');
    }

    const session = await GameSessionModel.findById(room.activeGameSessionId).session(mongoSession);
    if (!session || session.status !== 'RUNNING') {
      throw new AppError(
        400,
        session?.status === 'PAUSED'
          ? 'Game is currently paused by the event handler'
          : 'Room game is not running',
        'GAME_NOT_RUNNING',
      );
    }

    // Idempotent replay check
    const existingByKey = await QuestionPurchaseModel.findOne({
      idempotencyKey: params.idempotencyKey,
    }).session(mongoSession);

    if (existingByKey) {
      const q = await QuestionModel.findById(existingByKey.questionId)
        .select('+correctAnswer')
        .session(mongoSession);
      const wallet = await WalletModel.findOne({
        teamId: team._id,
        sessionId: session._id,
      }).session(mongoSession);
      if (!q || !wallet) throw new AppError(500, 'State missing for replay attempt');
      return {
        roomId: room._id.toString(),
        attemptDoc: existingByKey,
        questionDoc: q,
        teamName: team.name,
        walletBalance: wallet.balance,
        duplicate: true,
      };
    }

    // Enforce handler-selected turn (only the team clicked by the Event Handler can buy 1 question)
    if (DEFAULT_GAME_RULES.requireHandlerTeamSelection) {
      const selectedId = session.selectedTeamId?.toString() ?? null;
      if (!selectedId) {
        throw new AppError(
          403,
          'Waiting for the Event Handler to select your team before buying a question.',
          'TURN_NOT_ASSIGNED',
        );
      }
      if (selectedId !== team._id.toString()) {
        const selectedTeam = await TeamModel.findById(selectedId)
          .select('name')
          .session(mongoSession)
          .lean();
        throw new AppError(
          403,
          `It is currently ${selectedTeam?.name ?? 'another team'}'s turn. Please wait for the Event Handler to select your team.`,
          'NOT_YOUR_TURN',
        );
      }
    }

    // Enforce room-wide single active team lock (only ONE team in a room can access a question at a time)
    if (DEFAULT_GAME_RULES.oneActiveTeamPerRoom) {
      const roomActive = await QuestionPurchaseModel.findOne({
        sessionId: session._id,
        roomId: room._id,
        status: 'ACTIVE',
      }).session(mongoSession);
      if (roomActive) {
        if (roomActive.teamId.toString() === team._id.toString()) {
          throw new AppError(
            409,
            'You already have an active question. Answer or skip it first.',
            'ACTIVE_ATTEMPT_EXISTS',
          );
        }
        const activeTeam = await TeamModel.findById(roomActive.teamId)
          .select('name')
          .session(mongoSession)
          .lean();
        throw new AppError(
          409,
          `${activeTeam?.name ?? 'Another team'} is currently answering a question in this room. Please wait for their turn to end.`,
          'ROOM_LOCKED_BY_OTHER_TEAM',
        );
      }
    } else if (!DEFAULT_GAME_RULES.allowMultipleActiveAttempts) {
      const active = await QuestionPurchaseModel.findOne({
        sessionId: session._id,
        teamId: team._id,
        status: 'ACTIVE',
      }).session(mongoSession);
      if (active) {
        throw new AppError(
          409,
          'You already have an active question. Answer or skip it first.',
          'ACTIVE_ATTEMPT_EXISTS',
        );
      }
    }

    // Validate player-chosen purchase amount against stage range
    const stakeAmount = Math.round(params.purchaseAmount);
    if (!isValidPurchaseAmount(session.currentStage, stakeAmount)) {
      const { min, max } = getStageStakeRange(session.currentStage);
      const stageLabel = session.currentStage.replace(/_/g, ' ');
      throw new AppError(
        400,
        max === null
          ? `Purchase amount for ${stageLabel} must be at least ${min.toLocaleString()}.`
          : `Purchase amount for ${stageLabel} must be between ${min.toLocaleString()} and ${max.toLocaleString()}.`,
        'INVALID_STAKE_RANGE',
      );
    }

    // Ensure question belongs to the current stage of this room session
    const rq = await RoomQuestionModel.findOne({
      sessionId: session._id,
      questionId: params.questionId,
      stage: session.currentStage,
    }).session(mongoSession);
    if (!rq) {
      throw new AppError(400, 'Question is not available in the current stage', 'INVALID_STAGE_QUESTION');
    }

    // Enforce room-wide question claim lock: once ANY team in the room selects a question, no other team can buy it
    const alreadyClaimed = await QuestionPurchaseModel.findOne({
      sessionId: session._id,
      questionId: params.questionId,
    }).session(mongoSession);
    if (alreadyClaimed) {
      const claimTeam = await TeamModel.findById(alreadyClaimed.teamId)
        .select('name')
        .session(mongoSession)
        .lean();
      throw new AppError(
        409,
        alreadyClaimed.teamId.toString() === team._id.toString()
          ? 'Your team has already purchased this question'
          : `This question was already selected by ${claimTeam?.name ?? 'another team'}`,
        'QUESTION_ALREADY_CLAIMED',
      );
    }

    const question = await QuestionModel.findById(params.questionId)
      .select('+correctAnswer')
      .session(mongoSession);
    if (!question || !question.isActive) {
      throw new AppError(404, 'Question not found', 'QUESTION_NOT_FOUND');
    }
    if (question.isPublished === false) {
      throw new AppError(
        403,
        'This question is currently unpublished by the admin.',
        'QUESTION_UNPUBLISHED',
      );
    }

    const durationSeconds = resolveQuestionDuration(session.currentStage, question.durationSeconds);
    const startedAt = new Date();
    const deadlineAt = new Date(startedAt.getTime() + durationSeconds * 1000);

    // Ensure wallet exists before debit
    await ensureWallet(
      {
        teamId: team._id,
        roomId: room._id,
        sessionId: session._id,
        initialBalance: team.initialBalanceOverride ?? room.defaultWalletBalance,
      },
      mongoSession,
    );

    const [attemptDoc] = await QuestionPurchaseModel.create(
      [
        {
          sessionId: session._id,
          roomId: room._id,
          teamId: team._id,
          questionId: question._id,
          stage: session.currentStage,
          purchaseAmount: stakeAmount,
          status: 'ACTIVE',
          startedAt,
          deadlineAt,
          durationSeconds,
          extraTimeSeconds: 0,
          removedOptions: [],
          lifelinesUsed: [],
          idempotencyKey: params.idempotencyKey,
        },
      ],
      { session: mongoSession ?? undefined },
    );

    const { wallet } = await applyWalletMutation(
      {
        teamId: team._id,
        roomId: room._id,
        sessionId: session._id,
        attemptId: attemptDoc._id,
        type: 'PURCHASE',
        delta: -stakeAmount,
        idempotencyKey: `purchase:${params.idempotencyKey}`,
        description: `Purchased ${session.currentStage} Q#${rq.order} (stake ${stakeAmount})`,
      },
      mongoSession,
    );

    return {
      roomId: room._id.toString(),
      attemptDoc,
      questionDoc: question,
      teamName: team.name,
      walletBalance: wallet.balance,
      duplicate: false,
    };
  });

  const payout = calculateCorrectPayout({
    purchaseAmount: result.attemptDoc.purchaseAmount,
    usedFiftyFifty: result.attemptDoc.lifelinesUsed.includes('FIFTY_FIFTY'),
    extraTimeSeconds: result.attemptDoc.extraTimeSeconds,
  });

  // Safe DTO — never leak correctAnswer to team
  const attempt = buildActiveAttemptDTO(result.attemptDoc, result.questionDoc, false);

  const handlerAttempt: HandlerAttemptDTO = {
    id: result.attemptDoc._id.toString(),
    teamId: result.attemptDoc.teamId.toString(),
    teamName: result.teamName,
    questionId: result.questionDoc._id.toString(),
    questionText: result.questionDoc.text,
    questionType: result.questionDoc.type,
    options: result.questionDoc.options ?? [],
    removedOptions: result.attemptDoc.removedOptions ?? [],
    stage: result.attemptDoc.stage,
    purchaseAmount: result.attemptDoc.purchaseAmount,
    status: result.attemptDoc.status,
    startedAt: result.attemptDoc.startedAt.toISOString(),
    deadlineAt: result.attemptDoc.deadlineAt.toISOString(),
    durationSeconds: result.attemptDoc.durationSeconds,
    extraTimeSeconds: result.attemptDoc.extraTimeSeconds,
    lifelinesUsed: result.attemptDoc.lifelinesUsed,
    potentialReturn: payout.potentialReturn,
    // Never include correctAnswer in handler broadcast payloads (Super Admin only)
  };

  if (!result.duplicate) {
    await logAudit({
      actorUsername: params.actorUsername,
      actorRole: 'TEAM',
      roomId: result.roomId,
      action: 'QUESTION_PURCHASED',
      targetType: 'QuestionPurchase',
      targetId: attempt.id,
      metadata: { stage: attempt.stage, amount: attempt.purchaseAmount },
    });
  }

  const roomActiveTurn: RoomActiveTurnDTO = {
    teamId: result.attemptDoc.teamId.toString(),
    teamName: result.teamName,
    stage: result.attemptDoc.stage,
    phase: 'ANSWERING',
    deadlineAt: result.attemptDoc.deadlineAt.toISOString(),
    durationSeconds: result.attemptDoc.durationSeconds,
  };

  return {
    roomId: result.roomId,
    attempt,
    handlerAttempt,
    roomActiveTurn,
    walletBalance: result.walletBalance,
    serverTime: new Date().toISOString(),
    duplicate: result.duplicate,
  };
}

export async function activateLifeline(params: {
  teamId: string;
  attemptId: string;
  type: LifelineType;
  extraSeconds?: number;
  idempotencyKey: string;
  actorUsername: string;
}): Promise<{
  roomId: string;
  teamName: string;
  attempt: ActiveAttemptDTO;
  walletBalance: number;
  refunded: boolean;
  serverTime: string;
  reveal?: AnswerRevealedDTO;
}> {
  const result = await runInTransaction(async (mongoSession) => {
    const attempt = await QuestionPurchaseModel.findById(params.attemptId).session(mongoSession);
    if (!attempt) throw new AppError(404, 'Attempt not found', 'ATTEMPT_NOT_FOUND');
    if (attempt.teamId.toString() !== params.teamId) {
      throw new AppError(403, 'Attempt does not belong to this team', 'FORBIDDEN');
    }
    if (attempt.status !== 'ACTIVE') {
      throw new AppError(400, 'Lifelines can only be used on an active question', 'ATTEMPT_NOT_ACTIVE');
    }

    const session = await GameSessionModel.findById(attempt.sessionId).session(mongoSession);
    if (!session || session.status !== 'RUNNING') {
      throw new AppError(400, 'Game is not running', 'GAME_NOT_RUNNING');
    }

    const now = new Date();
    if (now > attempt.deadlineAt) {
      throw new AppError(400, 'Time has expired for this question', 'DEADLINE_PASSED');
    }

    // Check if already used this lifeline on this attempt
    if (attempt.lifelinesUsed.includes(params.type)) {
      throw new AppError(409, `${params.type} has already been used on this question`, 'LIFELINE_ALREADY_USED');
    }

    // Enforce max ONE lifeline per stage per team
    const stageUsage = await LifelineUsageModel.findOne({
      sessionId: attempt.sessionId,
      teamId: attempt.teamId,
      stage: attempt.stage,
    }).session(mongoSession);
    if (stageUsage) {
      throw new AppError(
        409,
        `Only 1 lifeline can be used per stage — you already used ${stageUsage.type.replace('_', '-')} in the ${attempt.stage.replace('_', ' ')} stage.`,
        'LIFELINE_STAGE_LIMIT',
      );
    }

    // Enforce once per lifeline type across the ENTIRE game session (max 3 lifelines total)
    const existingUsage = await LifelineUsageModel.findOne({
      sessionId: attempt.sessionId,
      teamId: attempt.teamId,
      type: params.type,
    }).session(mongoSession);
    if (existingUsage) {
      throw new AppError(
        409,
        `You have already used ${params.type.replace('_', '-')} — each lifeline can only be used once across the whole game.`,
        'LIFELINE_GAME_LIMIT',
      );
    }

    const totalUsed = await LifelineUsageModel.countDocuments({
      sessionId: attempt.sessionId,
      teamId: attempt.teamId,
    }).session(mongoSession);
    if (totalUsed >= 3) {
      throw new AppError(
        409,
        'You have already used all 3 lifelines allowed for the entire game.',
        'LIFELINE_GAME_LIMIT',
      );
    }

    const question = await QuestionModel.findById(attempt.questionId)
      .select('+correctAnswer +explanation')
      .session(mongoSession);
    if (!question) throw new AppError(404, 'Question not found', 'QUESTION_NOT_FOUND');

    let walletBalance = 0;
    let refunded = false;

    if (params.type === 'FIFTY_FIFTY') {
      if (!question.lifelines.fiftyFifty || question.options.length !== 4) {
        throw new AppError(
          400,
          '50-50 is only eligible on 4-option multiple-choice questions',
          'LIFELINE_INELIGIBLE',
        );
      }
      const removals = selectFiftyFiftyRemovals(question.options, question.correctAnswer);
      attempt.removedOptions = removals;
      attempt.lifelinesUsed.push('FIFTY_FIFTY');
      await attempt.save({ session: mongoSession ?? undefined });

      await LifelineUsageModel.create(
        [
          {
            sessionId: attempt.sessionId,
            roomId: attempt.roomId,
            teamId: attempt.teamId,
            attemptId: attempt._id,
            stage: attempt.stage,
            type: 'FIFTY_FIFTY',
            metadata: { removedCount: removals.length },
            idempotencyKey: params.idempotencyKey,
          },
        ],
        { session: mongoSession ?? undefined },
      );

      const wallet = await WalletModel.findOne({
        teamId: attempt.teamId,
        sessionId: attempt.sessionId,
      }).session(mongoSession);
      walletBalance = wallet?.balance ?? 0;
    } else if (params.type === 'EXTRA_TIME') {
      if (!question.lifelines.extraTime) {
        throw new AppError(400, 'Extra Time is disabled for this question', 'LIFELINE_INELIGIBLE');
      }
      const extra = Math.min(
        DEFAULT_GAME_RULES.maxExtraTimeSeconds,
        Math.max(DEFAULT_GAME_RULES.minExtraTimeSeconds, Math.round(params.extraSeconds ?? 0)),
      );
      attempt.extraTimeSeconds = extra;
      attempt.deadlineAt = new Date(attempt.deadlineAt.getTime() + extra * 1000);
      attempt.durationSeconds += extra;
      attempt.lifelinesUsed.push('EXTRA_TIME');
      await attempt.save({ session: mongoSession ?? undefined });

      await LifelineUsageModel.create(
        [
          {
            sessionId: attempt.sessionId,
            roomId: attempt.roomId,
            teamId: attempt.teamId,
            attemptId: attempt._id,
            stage: attempt.stage,
            type: 'EXTRA_TIME',
            metadata: { extraSeconds: extra },
            idempotencyKey: params.idempotencyKey,
          },
        ],
        { session: mongoSession ?? undefined },
      );

      const wallet = await WalletModel.findOne({
        teamId: attempt.teamId,
        sessionId: attempt.sessionId,
      }).session(mongoSession);
      walletBalance = wallet?.balance ?? 0;
    } else if (params.type === 'SKIP') {
      if (!question.lifelines.skip) {
        throw new AppError(400, 'Skip is disabled for this question', 'LIFELINE_INELIGIBLE');
      }
      const settlement = calculateSettlementReturn('SKIP', {
        purchaseAmount: attempt.purchaseAmount,
        usedFiftyFifty: attempt.lifelinesUsed.includes('FIFTY_FIFTY'),
        extraTimeSeconds: attempt.extraTimeSeconds,
      });

      const updated = await QuestionPurchaseModel.findOneAndUpdate(
        { _id: attempt._id, status: 'ACTIVE' },
        {
          $set: {
            status: 'SKIPPED',
            returnAmount: settlement.returnAmount,
            netChange: settlement.netChange,
            settledAt: now,
          },
          $addToSet: { lifelinesUsed: 'SKIP' },
        },
        { new: true, session: mongoSession ?? undefined },
      );
      if (!updated) {
        throw new AppError(409, 'Attempt has already been settled', 'ALREADY_SETTLED');
      }

      await LifelineUsageModel.create(
        [
          {
            sessionId: attempt.sessionId,
            roomId: attempt.roomId,
            teamId: attempt.teamId,
            attemptId: attempt._id,
            stage: attempt.stage,
            type: 'SKIP',
            metadata: { refundedAmount: settlement.returnAmount },
            idempotencyKey: params.idempotencyKey,
          },
        ],
        { session: mongoSession ?? undefined },
      );

      const { wallet } = await applyWalletMutation(
        {
          teamId: attempt.teamId,
          roomId: attempt.roomId,
          sessionId: attempt.sessionId,
          attemptId: attempt._id,
          type: 'REFUND',
          delta: settlement.returnAmount,
          idempotencyKey: `skip-refund:${attempt._id.toString()}`,
          description: `Skip refund (${attempt.stage})`,
        },
        mongoSession,
      );

      walletBalance = wallet.balance;
      refunded = true;
      // Turn complete: clear handler selection so handler picks the next team
      session.selectedTeamId = null;
      session.turnVersion = (session.turnVersion ?? 0) + 1;
      await session.save({ session: mongoSession ?? undefined });
      return {
        roomId: attempt.roomId.toString(),
        attemptDoc: updated,
        questionDoc: question,
        walletBalance,
        refunded,
      };
    }

    return {
      roomId: attempt.roomId.toString(),
      attemptDoc: attempt,
      questionDoc: question,
      walletBalance,
      refunded,
    };
  });

  await logAudit({
    actorUsername: params.actorUsername,
    actorRole: 'TEAM',
    roomId: result.roomId,
    action: `LIFELINE_${params.type}`,
    targetType: 'QuestionPurchase',
    targetId: result.attemptDoc._id.toString(),
    metadata: params.type === 'EXTRA_TIME' ? { extraSeconds: params.extraSeconds } : {},
  });

  const serverTime = new Date().toISOString();
  const teamDoc = await TeamModel.findById(result.attemptDoc.teamId).select('name').lean();
  const teamName = teamDoc?.name ?? 'Team';
  let reveal: AnswerRevealedDTO | undefined;
  if (result.refunded) {
    reveal = {
      attemptId: result.attemptDoc._id.toString(),
      teamId: result.attemptDoc.teamId.toString(),
      teamName,
      questionText: result.questionDoc.text,
      outcome: 'SKIPPED',
      correctOption: getCorrectOptionLetter(
        result.questionDoc.options,
        result.questionDoc.correctAnswer,
      ),
      correctAnswer: result.questionDoc.correctAnswer,
      netChange: result.attemptDoc.netChange,
      serverTime,
    };
  }

  return {
    roomId: result.roomId,
    teamName,
    attempt: buildActiveAttemptDTO(result.attemptDoc, result.questionDoc, result.refunded),
    walletBalance: result.walletBalance,
    refunded: result.refunded,
    serverTime,
    reveal,
  };
}

export async function submitAnswer(params: {
  teamId: string;
  attemptId: string;
  answer: string;
  idempotencyKey: string;
  actorUsername: string;
}): Promise<{
  roomId: string;
  attempt: ActiveAttemptDTO;
  walletBalance: number;
  outcome: 'ANSWERED_CORRECT' | 'ANSWERED_WRONG' | 'PENDING_REVIEW';
  serverTime: string;
  reveal?: AnswerRevealedDTO;
}> {
  const result = await runInTransaction(async (mongoSession) => {
    const attempt = await QuestionPurchaseModel.findById(params.attemptId).session(mongoSession);
    if (!attempt) throw new AppError(404, 'Attempt not found', 'ATTEMPT_NOT_FOUND');
    if (attempt.teamId.toString() !== params.teamId) {
      throw new AppError(403, 'Attempt does not belong to this team', 'FORBIDDEN');
    }

    const question = await QuestionModel.findById(attempt.questionId)
      .select('+correctAnswer +acceptedAnswers +explanation')
      .session(mongoSession);
    if (!question) throw new AppError(404, 'Question not found', 'QUESTION_NOT_FOUND');

    if (attempt.status !== 'ACTIVE') {
      throw new AppError(409, 'This question attempt has already been submitted or settled', 'ALREADY_SUBMITTED');
    }

    const session = await GameSessionModel.findById(attempt.sessionId).session(mongoSession);
    if (!session || session.status !== 'RUNNING') {
      throw new AppError(400, 'Game is not currently running', 'GAME_NOT_RUNNING');
    }

    const now = new Date();
    if (now > attempt.deadlineAt) {
      // Atomically expire right here so the team gets authoritative feedback
      await QuestionPurchaseModel.findOneAndUpdate(
        { _id: attempt._id, status: 'ACTIVE' },
        {
          $set: {
            status: 'EXPIRED',
            returnAmount: 0,
            netChange: -attempt.purchaseAmount,
            settledAt: now,
          },
        },
        { session: mongoSession ?? undefined },
      );
      session.selectedTeamId = null;
      session.turnVersion = (session.turnVersion ?? 0) + 1;
      await session.save({ session: mongoSession ?? undefined });
      throw new AppError(400, 'Deadline passed — attempt expired', 'DEADLINE_PASSED');
    }

    const evalOutcome = evaluateAnswer({
      type: question.type,
      submittedAnswer: params.answer,
      correctAnswer: question.correctAnswer,
      acceptedAnswers: question.acceptedAnswers,
      options: question.options,
      requiresManualReview: question.requiresManualReview,
    });

    if (evalOutcome === 'PENDING_REVIEW') {
      const updated = await QuestionPurchaseModel.findOneAndUpdate(
        { _id: attempt._id, status: 'ACTIVE' },
        {
          $set: {
            status: 'PENDING_REVIEW',
            answer: params.answer,
            submittedAt: now,
          },
        },
        { new: true, session: mongoSession ?? undefined },
      );
      if (!updated) throw new AppError(409, 'Attempt already submitted', 'ALREADY_SUBMITTED');

      await AnswerModel.create(
        [
          {
            attemptId: updated._id,
            sessionId: updated.sessionId,
            roomId: updated.roomId,
            teamId: updated.teamId,
            questionId: updated.questionId,
            submittedAnswer: params.answer,
            evaluationType: 'MANUAL',
            submittedAt: now,
          },
        ],
        { session: mongoSession ?? undefined },
      );

      const wallet = await WalletModel.findOne({
        teamId: attempt.teamId,
        sessionId: attempt.sessionId,
      }).session(mongoSession);

      // Turn complete: clear handler selection so handler picks the next team
      session.selectedTeamId = null;
      session.turnVersion = (session.turnVersion ?? 0) + 1;
      await session.save({ session: mongoSession ?? undefined });

      return {
        roomId: attempt.roomId.toString(),
        attemptDoc: updated,
        questionDoc: question,
        walletBalance: wallet?.balance ?? 0,
        outcome: 'PENDING_REVIEW' as const,
      };
    }

    const isCorrect = evalOutcome === 'CORRECT';
    const settlement = calculateSettlementReturn(isCorrect ? 'CORRECT' : 'WRONG', {
      purchaseAmount: attempt.purchaseAmount,
      usedFiftyFifty: attempt.lifelinesUsed.includes('FIFTY_FIFTY'),
      extraTimeSeconds: attempt.extraTimeSeconds,
    });

    const newStatus: 'ANSWERED_CORRECT' | 'ANSWERED_WRONG' = isCorrect
      ? 'ANSWERED_CORRECT'
      : 'ANSWERED_WRONG';

    const updated = await QuestionPurchaseModel.findOneAndUpdate(
      { _id: attempt._id, status: 'ACTIVE' },
      {
        $set: {
          status: newStatus,
          answer: params.answer,
          isCorrect,
          submittedAt: now,
          returnAmount: settlement.returnAmount,
          netChange: settlement.netChange,
          settledAt: now,
        },
      },
      { new: true, session: mongoSession ?? undefined },
    );
    if (!updated) throw new AppError(409, 'Attempt already settled', 'ALREADY_SETTLED');

    await AnswerModel.create(
      [
        {
          attemptId: updated._id,
          sessionId: updated.sessionId,
          roomId: updated.roomId,
          teamId: updated.teamId,
          questionId: updated.questionId,
          submittedAnswer: params.answer,
          evaluationType: 'AUTO',
          isCorrect,
          submittedAt: now,
          evaluatedAt: now,
        },
      ],
      { session: mongoSession ?? undefined },
    );

    let walletBalance = 0;
    if (settlement.returnAmount > 0) {
      const { wallet } = await applyWalletMutation(
        {
          teamId: attempt.teamId,
          roomId: attempt.roomId,
          sessionId: attempt.sessionId,
          attemptId: attempt._id,
          type: 'REWARD',
          delta: settlement.returnAmount,
          idempotencyKey: `settle:${attempt._id.toString()}`,
          description: `Correct answer payout (${attempt.stage})`,
        },
        mongoSession,
      );
      walletBalance = wallet.balance;
    } else {
      const wallet = await WalletModel.findOne({
        teamId: attempt.teamId,
        sessionId: attempt.sessionId,
      }).session(mongoSession);
      walletBalance = wallet?.balance ?? 0;
    }

    // Turn complete: clear handler selection so handler picks the next team
    session.selectedTeamId = null;
      session.turnVersion = (session.turnVersion ?? 0) + 1;
    await session.save({ session: mongoSession ?? undefined });

    return {
      roomId: attempt.roomId.toString(),
      attemptDoc: updated,
      questionDoc: question,
      walletBalance,
      outcome: newStatus,
    };
  });

  await logAudit({
    actorUsername: params.actorUsername,
    actorRole: 'TEAM',
    roomId: result.roomId,
    action: `ANSWER_${result.outcome}`,
    targetType: 'QuestionPurchase',
    targetId: result.attemptDoc._id.toString(),
  });

  const serverTime = new Date().toISOString();
  let reveal: AnswerRevealedDTO | undefined;
  if (result.outcome !== 'PENDING_REVIEW') {
    const teamDoc = await TeamModel.findById(result.attemptDoc.teamId).select('name').lean();
    reveal = {
      attemptId: result.attemptDoc._id.toString(),
      teamId: result.attemptDoc.teamId.toString(),
      teamName: teamDoc?.name ?? 'Team',
      questionText: result.questionDoc.text,
      outcome: result.outcome,
      correctOption: getCorrectOptionLetter(
        result.questionDoc.options,
        result.questionDoc.correctAnswer,
      ),
      correctAnswer: result.questionDoc.correctAnswer,
      submittedAnswer: result.attemptDoc.answer ?? undefined,
      netChange: result.attemptDoc.netChange,
      serverTime,
    };
  }

  return {
    roomId: result.roomId,
    attempt: buildActiveAttemptDTO(
      result.attemptDoc,
      result.questionDoc,
      result.outcome !== 'PENDING_REVIEW',
    ),
    walletBalance: result.walletBalance,
    outcome: result.outcome,
    serverTime,
    reveal,
  };
}

export async function manualEvaluateAttempt(params: {
  attemptId: string;
  roomId: string;
  isCorrect: boolean;
  note?: string;
  evaluatorId: string;
  evaluatorUsername: string;
  evaluatorRole: 'ADMIN' | 'HANDLER';
}): Promise<{
  roomId: string;
  teamId: string;
  attempt: ActiveAttemptDTO;
  walletBalance: number;
  reveal: AnswerRevealedDTO;
}> {
  const result = await runInTransaction(async (mongoSession) => {
    const attempt = await QuestionPurchaseModel.findById(params.attemptId).session(mongoSession);
    if (!attempt) throw new AppError(404, 'Attempt not found', 'ATTEMPT_NOT_FOUND');
    if (params.evaluatorRole === 'HANDLER' && attempt.roomId.toString() !== params.roomId) {
      throw new AppError(403, 'Cannot evaluate an attempt from another room', 'FORBIDDEN');
    }
    if (attempt.status !== 'PENDING_REVIEW') {
      throw new AppError(400, 'Attempt is not awaiting manual review', 'INVALID_STATE');
    }

    const question = await QuestionModel.findById(attempt.questionId)
      .select('+correctAnswer +explanation')
      .session(mongoSession);
    if (!question) throw new AppError(404, 'Question not found', 'QUESTION_NOT_FOUND');

    const now = new Date();
    const settlement = calculateSettlementReturn(params.isCorrect ? 'CORRECT' : 'WRONG', {
      purchaseAmount: attempt.purchaseAmount,
      usedFiftyFifty: attempt.lifelinesUsed.includes('FIFTY_FIFTY'),
      extraTimeSeconds: attempt.extraTimeSeconds,
    });
    const newStatus = params.isCorrect ? 'ANSWERED_CORRECT' : 'ANSWERED_WRONG';

    const updated = await QuestionPurchaseModel.findOneAndUpdate(
      { _id: attempt._id, status: 'PENDING_REVIEW' },
      {
        $set: {
          status: newStatus,
          isCorrect: params.isCorrect,
          returnAmount: settlement.returnAmount,
          netChange: settlement.netChange,
          settledAt: now,
          evaluationNote: params.note ?? null,
        },
      },
      { new: true, session: mongoSession ?? undefined },
    );
    if (!updated) throw new AppError(409, 'Attempt already evaluated', 'ALREADY_SETTLED');

    await AnswerModel.findOneAndUpdate(
      { attemptId: updated._id },
      {
        $set: {
          evaluationType: 'MANUAL',
          evaluatedBy: params.evaluatorId,
          isCorrect: params.isCorrect,
          note: params.note ?? null,
          evaluatedAt: now,
        },
      },
      { session: mongoSession ?? undefined },
    );

    let walletBalance = 0;
    if (settlement.returnAmount > 0) {
      const { wallet } = await applyWalletMutation(
        {
          teamId: attempt.teamId,
          roomId: attempt.roomId,
          sessionId: attempt.sessionId,
          attemptId: attempt._id,
          type: 'REWARD',
          delta: settlement.returnAmount,
          idempotencyKey: `settle:${attempt._id.toString()}`,
          description: `Manual review approved payout (${attempt.stage})`,
        },
        mongoSession,
      );
      walletBalance = wallet.balance;
    } else {
      const wallet = await WalletModel.findOne({
        teamId: attempt.teamId,
        sessionId: attempt.sessionId,
      }).session(mongoSession);
      walletBalance = wallet?.balance ?? 0;
    }

    return {
      roomId: attempt.roomId.toString(),
      teamId: attempt.teamId.toString(),
      attemptDoc: updated,
      questionDoc: question,
      walletBalance,
    };
  });

  await logAudit({
    actorId: params.evaluatorId,
    actorUsername: params.evaluatorUsername,
    actorRole: params.evaluatorRole,
    roomId: result.roomId,
    action: params.isCorrect ? 'MANUAL_EVAL_CORRECT' : 'MANUAL_EVAL_WRONG',
    targetType: 'QuestionPurchase',
    targetId: result.attemptDoc._id.toString(),
    metadata: params.note ? { note: params.note } : {},
  });

  const teamDoc = await TeamModel.findById(result.teamId).select('name').lean();
  const serverTime = new Date().toISOString();
  const settledOutcome: 'ANSWERED_CORRECT' | 'ANSWERED_WRONG' = params.isCorrect
    ? 'ANSWERED_CORRECT'
    : 'ANSWERED_WRONG';

  return {
    roomId: result.roomId,
    teamId: result.teamId,
    attempt: buildActiveAttemptDTO(
      result.attemptDoc,
      result.questionDoc,
      params.evaluatorRole === 'ADMIN',
    ),
    walletBalance: result.walletBalance,
    reveal: {
      attemptId: result.attemptDoc._id.toString(),
      teamId: result.teamId,
      teamName: teamDoc?.name ?? 'Team',
      questionText: result.questionDoc.text,
      outcome: settledOutcome,
      correctOption: getCorrectOptionLetter(
        result.questionDoc.options,
        result.questionDoc.correctAnswer,
      ),
      correctAnswer: result.questionDoc.correctAnswer,
      submittedAnswer: result.attemptDoc.answer ?? undefined,
      netChange: result.attemptDoc.netChange,
      serverTime,
    },
  };
}

export async function selectTurnTeam(params: {
  roomId: string;
  teamId: string | null;
  actorId: string;
  actorUsername: string;
  actorRole: 'ADMIN' | 'HANDLER';
}): Promise<{
  roomId: string;
  activeTurn: RoomActiveTurnDTO | null;
  turnVersion: number;
  serverTime: string;
}> {
  const room = await RoomModel.findById(params.roomId).select('_id activeGameSessionId').lean();
  if (!room || !room.activeGameSessionId) {
    throw new AppError(400, 'Room does not have a prepared game session', 'NO_SESSION');
  }

  // Run session, active-attempt, and team lookups in parallel to eliminate sequential Atlas latency
  const [session, activeAttempt, team] = await Promise.all([
    GameSessionModel.findById(room.activeGameSessionId).select('_id currentStage').lean(),
    QuestionPurchaseModel.findOne({
      sessionId: room.activeGameSessionId,
      roomId: room._id,
      status: 'ACTIVE',
    })
      .select('teamId')
      .lean(),
    params.teamId
      ? TeamModel.findOne({
          _id: params.teamId,
          roomId: room._id,
          isActive: true,
        })
          .select('_id name')
          .lean()
      : Promise.resolve(null),
  ]);

  if (!session) throw new AppError(404, 'Game session not found', 'NO_SESSION');

  // Cannot switch or clear the turn while a question is actively being answered
  if (activeAttempt) {
    throw new AppError(
      409,
      'A team is currently answering a question. Wait until they finish before choosing another team.',
      'ATTEMPT_IN_PROGRESS',
    );
  }

  if (!params.teamId) {
    const updated = await GameSessionModel.findByIdAndUpdate(
      session._id,
      { $set: { selectedTeamId: null }, $inc: { turnVersion: 1 } },
      { new: true, projection: { turnVersion: 1 } },
    ).lean();
    return {
      roomId: room._id.toString(),
      activeTurn: null,
      turnVersion: updated?.turnVersion ?? 0,
      serverTime: new Date().toISOString(),
    };
  }

  if (!team) {
    throw new AppError(404, 'Team not found in this room', 'TEAM_NOT_FOUND');
  }

  const updated = await GameSessionModel.findByIdAndUpdate(
    session._id,
    { $set: { selectedTeamId: team._id }, $inc: { turnVersion: 1 } },
    { new: true, projection: { turnVersion: 1 } },
  ).lean();

  // Non-blocking audit log so click response returns immediately
  void logAudit({
    actorId: params.actorId,
    actorUsername: params.actorUsername,
    actorRole: params.actorRole,
    roomId: room._id,
    action: 'TURN_TEAM_SELECTED',
    targetType: 'Team',
    targetId: team._id.toString(),
    metadata: { teamName: team.name, stage: session.currentStage },
  }).catch(() => {});

  return {
    roomId: room._id.toString(),
    activeTurn: {
      teamId: team._id.toString(),
      teamName: team.name,
      stage: session.currentStage,
      phase: 'SELECTED',
    },
    turnVersion: updated?.turnVersion ?? 0,
    serverTime: new Date().toISOString(),
  };
}

/**
 * Finds overdue ACTIVE attempts in RUNNING (non-paused) sessions and atomically marks them EXPIRED.
 */
export async function expireOverdueAttempts(): Promise<
  Array<{ roomId: string; teamId: string; attempt: ActiveAttemptDTO; reveal: AnswerRevealedDTO }>
> {
  const now = new Date();
  const runningSessions = await GameSessionModel.find({ status: 'RUNNING' })
    .select('_id')
    .lean();
  if (runningSessions.length === 0) return [];

  const overdue = await QuestionPurchaseModel.find({
    sessionId: { $in: runningSessions.map((s) => s._id) },
    status: 'ACTIVE',
    deadlineAt: { $lte: now },
  }).limit(50);

  const expired: Array<{
    roomId: string;
    teamId: string;
    attempt: ActiveAttemptDTO;
    reveal: AnswerRevealedDTO;
  }> = [];

  for (const att of overdue) {
    const updated = await QuestionPurchaseModel.findOneAndUpdate(
      { _id: att._id, status: 'ACTIVE', deadlineAt: { $lte: now } },
      {
        $set: {
          status: 'EXPIRED',
          returnAmount: 0,
          netChange: -att.purchaseAmount,
          settledAt: now,
        },
      },
      { new: true },
    );
    if (!updated) continue;

    const [q, teamDoc] = await Promise.all([
      QuestionModel.findById(updated.questionId).select('+correctAnswer +explanation'),
      TeamModel.findById(updated.teamId).select('name').lean(),
    ]);
    if (!q) continue;

    const serverTime = new Date().toISOString();
    expired.push({
      roomId: updated.roomId.toString(),
      teamId: updated.teamId.toString(),
      attempt: buildActiveAttemptDTO(updated, q, true),
      reveal: {
        attemptId: updated._id.toString(),
        teamId: updated.teamId.toString(),
        teamName: teamDoc?.name ?? 'Team',
        questionText: q.text,
        outcome: 'EXPIRED',
        correctOption: getCorrectOptionLetter(q.options, q.correctAnswer),
        correctAnswer: q.correctAnswer,
        netChange: updated.netChange,
        serverTime,
      },
    });

    // Turn complete: clear handler selection so handler picks the next team
    await GameSessionModel.findOneAndUpdate(
      { _id: updated.sessionId, selectedTeamId: updated.teamId },
      { $set: { selectedTeamId: null }, $inc: { turnVersion: 1 } },
    );

    await logAudit({
      actorUsername: 'system',
      actorRole: 'SYSTEM',
      roomId: updated.roomId,
      action: 'ATTEMPT_EXPIRED',
      targetType: 'QuestionPurchase',
      targetId: updated._id.toString(),
    });
  }

  return expired;
}
