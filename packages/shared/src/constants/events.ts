export const SOCKET_EVENTS = {
  // Client -> Server
  ROOM_JOIN: 'room:join',
  GAME_START: 'game:start',
  QUESTION_PURCHASE: 'question:purchase',
  LIFELINE_ACTIVATE: 'lifeline:activate',
  ANSWER_SUBMIT: 'answer:submit',

  // Server -> Client
  ROOM_STATE: 'room:state',
  TEAM_PRESENCE: 'team:presence',
  GAME_STATUS: 'game:status',
  STAGE_CHANGE: 'stage:change',
  QUESTION_REVEALED: 'question:revealed',
  TIMER_STARTED: 'timer:started',
  LIFELINE_UPDATED: 'lifeline:updated',
  ANSWER_EVALUATED: 'answer:evaluated',
  ANSWER_REVEALED: 'answer:revealed',
  WALLET_UPDATED: 'wallet:updated',
  LEADERBOARD_UPDATED: 'leaderboard:updated',
  ROOM_TURN: 'room:turn',
  SESSION_RECOVERED: 'session:recovered',
  SESSION_SUPERSEDED: 'session:superseded',
  ACTIVITY_LOG: 'activity:log',
} as const;

export const socketRoomName = {
  room: (roomId: string) => `room:${roomId}`,
  handler: (roomId: string) => `room:${roomId}:handler`,
  team: (roomId: string, teamId: string) => `room:${roomId}:team:${teamId}`,
};
