import { compareLeaderboardEntries, type LeaderboardEntryDTO } from '@cdc/shared';
import {
  LifelineUsageModel,
  QuestionPurchaseModel,
  RoomModel,
  TeamModel,
  WalletModel,
} from '../models/index.js';

export async function getLeaderboard(
  options: { roomId?: string; onlineTeamIds?: Set<string>; limit?: number } = {},
): Promise<LeaderboardEntryDTO[]> {
  const roomFilter = options.roomId ? { _id: options.roomId } : {};
  const rooms = await RoomModel.find(roomFilter).lean();
  const roomMap = new Map(rooms.map((r) => [r._id.toString(), r]));
  const roomIds = rooms.map((r) => r._id);

  if (roomIds.length === 0) return [];

  const teams = await TeamModel.find({ roomId: { $in: roomIds }, isActive: true }).lean();
  const activeSessionIds = rooms
    .map((r) => r.activeGameSessionId)
    .filter((id): id is NonNullable<typeof id> => Boolean(id));

  const [wallets, attempts, lifelineUsages] = activeSessionIds.length
    ? await Promise.all([
        WalletModel.find({ sessionId: { $in: activeSessionIds } }).lean(),
        QuestionPurchaseModel.find({ sessionId: { $in: activeSessionIds } })
          .select('teamId status settledAt')
          .lean(),
        LifelineUsageModel.find({ sessionId: { $in: activeSessionIds } })
          .select('teamId')
          .lean(),
      ])
    : [[], [], []];

  const walletByTeam = new Map(wallets.map((w) => [w.teamId.toString(), w.balance]));
  const lifelinesByTeam = new Map<string, number>();
  for (const u of lifelineUsages) {
    const key = u.teamId.toString();
    lifelinesByTeam.set(key, (lifelinesByTeam.get(key) ?? 0) + 1);
  }

  const statsMap = new Map<
    string,
    {
      attempted: number;
      correct: number;
      wrong: number;
      skipped: number;
      expired: number;
      pending: number;
      lastSettledAt: Date | null;
    }
  >();

  for (const att of attempts) {
    const key = att.teamId.toString();
    const s = statsMap.get(key) ?? {
      attempted: 0,
      correct: 0,
      wrong: 0,
      skipped: 0,
      expired: 0,
      pending: 0,
      lastSettledAt: null,
    };
    s.attempted += 1;
    if (att.status === 'ANSWERED_CORRECT') s.correct += 1;
    else if (att.status === 'ANSWERED_WRONG') s.wrong += 1;
    else if (att.status === 'SKIPPED') s.skipped += 1;
    else if (att.status === 'EXPIRED') s.expired += 1;
    else if (att.status === 'PENDING_REVIEW') s.pending += 1;

    if (att.settledAt && (!s.lastSettledAt || att.settledAt > s.lastSettledAt)) {
      s.lastSettledAt = att.settledAt;
    }
    statsMap.set(key, s);
  }

  const entries: Array<Omit<LeaderboardEntryDTO, 'rank'>> = teams.map((team) => {
    const room = roomMap.get(team.roomId.toString());
    const teamId = team._id.toString();
    const s = statsMap.get(teamId) ?? {
      attempted: 0,
      correct: 0,
      wrong: 0,
      skipped: 0,
      expired: 0,
      pending: 0,
      lastSettledAt: null,
    };
    const graded = s.correct + s.wrong;
    const accuracy = graded > 0 ? Math.round((s.correct / graded) * 100) : 0;

    return {
      teamId,
      teamName: team.name,
      teamLogoUrl: team.logoUrl,
      teamBackgroundImageUrl: team.backgroundImageUrl,
      roomId: team.roomId.toString(),
      roomName: room?.name ?? 'Unknown',
      roomCode: room?.code ?? 'N/A',
      balance: walletByTeam.get(teamId) ?? team.initialBalanceOverride ?? room?.defaultWalletBalance ?? 0,
      lifelinesUsed: lifelinesByTeam.get(teamId) ?? 0,
      attempted: s.attempted,
      correct: s.correct,
      wrong: s.wrong,
      skipped: s.skipped,
      expired: s.expired,
      pending: s.pending,
      accuracy,
      lastSettledAt: s.lastSettledAt ? s.lastSettledAt.toISOString() : null,
      isOnline: options.onlineTeamIds ? options.onlineTeamIds.has(teamId) : undefined,
    };
  });

  entries.sort(compareLeaderboardEntries);
  const sliced = options.limit && options.limit > 0 ? entries.slice(0, options.limit) : entries;
  return sliced.map((entry, idx) => ({ ...entry, rank: idx + 1 }));
}
