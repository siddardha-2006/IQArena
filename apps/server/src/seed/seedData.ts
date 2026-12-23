import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import {
  DEFAULT_GAME_RULES,
  STAGE_CONFIG,
  type FillInBlankMode,
  type QuestionType,
  type Stage,
} from '@cdc/shared';
import { logger } from '../config/logger.js';
import {
  AUDIO_UPLOAD_DIR,
  ensureAudioFileInGridFS,
  ensureAudioUploadDir,
} from '../config/uploads.js';
import { QuestionModel, RoomModel, TeamModel, UserModel } from '../models/index.js';
import { prepareRoomSession } from '../services/session.service.js';

interface SeedQuestion {
  stage: Stage;
  type: QuestionType;
  mediaMode?: FillInBlankMode;
  text: string;
  imageUrl?: string;
  audioUrl?: string;
  options: string[];
  correctAnswer: string;
  acceptedAnswers: string[];
  explanation: string;
  purchaseAmount: number;
  durationSeconds?: number;
  requiresManualReview?: boolean;
}

async function ensureSampleAudioFile(): Promise<string> {
  ensureAudioUploadDir();
  const filename = 'sample-chime.wav';
  const fullPath = path.join(AUDIO_UPLOAD_DIR, filename);
  let buf: Buffer;
  if (fs.existsSync(fullPath)) {
    buf = fs.readFileSync(fullPath);
  } else {
    const sampleRate = 22050;
    const durationSec = 1.2;
    const numSamples = Math.floor(sampleRate * durationSec);
    buf = Buffer.alloc(44 + numSamples * 2);
    buf.write('RIFF', 0);
    buf.writeUInt32LE(36 + numSamples * 2, 4);
    buf.write('WAVE', 8);
    buf.write('fmt ', 12);
    buf.writeUInt32LE(16, 16);
    buf.writeUInt16LE(1, 20);
    buf.writeUInt16LE(1, 22);
    buf.writeUInt32LE(sampleRate, 24);
    buf.writeUInt32LE(sampleRate * 2, 28);
    buf.writeUInt16LE(2, 32);
    buf.writeUInt16LE(16, 34);
    buf.write('data', 36);
    buf.writeUInt32LE(numSamples * 2, 40);
    for (let i = 0; i < numSamples; i++) {
      const t = i / sampleRate;
      const env = Math.exp(-t * 3.2);
      const wave =
        (Math.sin(2 * Math.PI * 523.25 * t) * 0.45 +
          Math.sin(2 * Math.PI * 659.25 * t) * 0.35 +
          Math.sin(2 * Math.PI * 783.99 * t) * 0.25) *
        env;
      buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(wave * 18000))), 44 + i * 2);
    }
    fs.writeFileSync(fullPath, buf);
  }
  await ensureAudioFileInGridFS({
    buffer: buf,
    filename,
    originalName: filename,
    contentType: 'audio/wav',
  });
  return `/api/uploads/audio/${filename}`;
}

const SAMPLE_AUDIO_URL = '/api/uploads/audio/sample-chime.wav';
const SAMPLE_IMAGE_URL = '/images/team-logo-example.jpg';

const curatedQuestions: SeedQuestion[] = [
  // EASY highlights
  {
    stage: 'EASY',
    type: 'MCQ',
    text: 'Which data structure follows the Last-In, First-Out (LIFO) principle?',
    options: ['Queue', 'Stack', 'Linked List', 'Binary Heap'],
    correctAnswer: 'Stack',
    acceptedAnswers: [],
    explanation: 'A stack pushes and pops elements from the same end (LIFO).',
    purchaseAmount: 200,
  },
  {
    stage: 'EASY',
    type: 'MCQ',
    text: 'What does HTTP status code 404 indicate?',
    options: ['Unauthorized', 'Not Found', 'Internal Server Error', 'Too Many Requests'],
    correctAnswer: 'Not Found',
    acceptedAnswers: [],
    explanation: 'HTTP 404 means the server could not find the requested resource.',
    purchaseAmount: 200,
  },
  {
    stage: 'EASY',
    type: 'MCQ',
    text: 'In relational databases, a primary key can contain NULL values. Is that statement True or False?',
    options: ['False', 'True', 'Only in MySQL', 'Only for foreign keys'],
    correctAnswer: 'False',
    acceptedAnswers: [],
    explanation: 'A primary key uniquely identifies each row and must be NOT NULL.',
    purchaseAmount: 750,
  },
  {
    stage: 'EASY',
    type: 'FILL_IN_BLANK',
    mediaMode: 'TEXT',
    text: 'One standard byte equals ___ bits.',
    options: [],
    correctAnswer: '8',
    acceptedAnswers: ['8 bits', 'eight'],
    explanation: 'One standard byte equals 8 bits.',
    purchaseAmount: 750,
  },
  {
    stage: 'EASY',
    type: 'AUDIO_BASED',
    audioUrl: SAMPLE_AUDIO_URL,
    text: 'Listen to the chime played above. What kind of musical chord does this three-note sound form?',
    options: ['Major Triad', 'Silent Tone', 'White Noise', 'Square Buzz'],
    correctAnswer: 'Major Triad',
    acceptedAnswers: [],
    explanation: 'C5, E5, and G5 together form a bright C major triad.',
    purchaseAmount: 750,
  },
  {
    stage: 'EASY',
    type: 'IMAGE_BASED',
    imageUrl: SAMPLE_IMAGE_URL,
    text: 'Identify the brand style shown in this team emblem image.',
    options: ['Esports Crest', 'Spreadsheet Grid', 'Weather Map', 'Barcode Label'],
    correctAnswer: 'Esports Crest',
    acceptedAnswers: [],
    explanation: 'This demo emblem is an arena esports crest.',
    purchaseAmount: 750,
  },
  // MEDIUM highlights
  {
    stage: 'MEDIUM',
    type: 'MCQ',
    text: 'What is the average-case time complexity of searching in a balanced Binary Search Tree?',
    options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
    correctAnswer: 'O(log n)',
    acceptedAnswers: [],
    explanation: 'A balanced BST halves the search space at each comparison.',
    purchaseAmount: 400,
  },
  {
    stage: 'MEDIUM',
    type: 'MCQ',
    text: 'Which Git command creates a new commit that reverses the changes of a previous commit safely on a shared branch?',
    options: ['git reset --hard', 'git revert', 'git rebase', 'git stash'],
    correctAnswer: 'git revert',
    acceptedAnswers: [],
    explanation: 'git revert appends a new inverse commit without rewriting shared history.',
    purchaseAmount: 400,
  },
  {
    stage: 'MEDIUM',
    type: 'FILL_IN_BLANK',
    mediaMode: 'TEXT',
    text: 'The S in SOLID stands for the ___ Principle.',
    options: [],
    correctAnswer: 'Single Responsibility',
    acceptedAnswers: ['Single Responsibility Principle', 'SRP'],
    explanation: 'The S in SOLID stands for the Single Responsibility Principle.',
    purchaseAmount: 1500,
  },
  // HARD highlights
  {
    stage: 'HARD',
    type: 'MCQ',
    text: 'Which consensus algorithm underpins MongoDB replica set leader elections?',
    options: ['Paxos', 'Raft-inspired protocol', 'Proof of Work', 'Two-Phase Commit'],
    correctAnswer: 'Raft-inspired protocol',
    acceptedAnswers: [],
    explanation: 'MongoDB uses a Raft-inspired replication election protocol for replica sets.',
    purchaseAmount: 600,
  },
  {
    stage: 'HARD',
    type: 'MCQ',
    text: 'Two teams simultaneously click "Purchase" on the last available credit balance. Which database mechanism best prevents a negative balance?',
    options: [
      'Client-side button disable only',
      'Atomic conditional update inside a transaction',
      'Delaying the request with setTimeout',
      'Caching the balance in localStorage',
    ],
    correctAnswer: 'Atomic conditional update inside a transaction',
    acceptedAnswers: [],
    explanation: 'Server-side conditional atomic updates and transactions prevent race conditions.',
    purchaseAmount: 3000,
  },
  // VERY_HARD highlights
  {
    stage: 'VERY_HARD',
    type: 'MCQ',
    text: 'Under the CAP theorem, during a network partition a distributed system must choose between:',
    options: [
      'Caching and Persistence',
      'Consistency and Availability',
      'Concurrency and Atomicity',
      'Compression and Bandwidth',
    ],
    correctAnswer: 'Consistency and Availability',
    acceptedAnswers: [],
    explanation: 'When a partition (P) occurs, a system sacrifices either consistency (C) or availability (A).',
    purchaseAmount: 5000,
  },
  {
    stage: 'VERY_HARD',
    type: 'MCQ',
    text: 'A snail climbs 3m up a 10m pole each day and slips 2m back each night. On which day does it reach the top?',
    options: ['7th day', '8th day', '9th day', '10th day'],
    correctAnswer: '8th day',
    acceptedAnswers: [],
    explanation: 'After 7 nights it is at 7m; on the 8th day it climbs 3m to reach 10m.',
    purchaseAmount: 5000,
  },
  // TRICK_OR_TREAT highlights
  {
    stage: 'TRICK_OR_TREAT',
    type: 'MCQ',
    text: 'TRICK! A bat and a ball cost 110 credits together. The bat costs 100 credits more than the ball. How much does the ball cost?',
    options: ['5 credits', '10 credits', '15 credits', '20 credits'],
    correctAnswer: '5 credits',
    acceptedAnswers: [],
    explanation: 'Ball = 5, Bat = 105, Sum = 110, Difference = 100.',
    purchaseAmount: 5000,
    durationSeconds: 30,
  },
  {
    stage: 'TRICK_OR_TREAT',
    type: 'FILL_IN_BLANK',
    mediaMode: 'TEXT',
    text: 'TREAT! If you purchase a 1000-credit question and answer correctly with NO lifelines, your wallet receives ___ credits back.',
    options: [],
    correctAnswer: '2000',
    acceptedAnswers: ['2000 credits'],
    explanation: 'Normal 2x return sends back purchase (1000) + profit (1000) = 2000.',
    purchaseAmount: 5000,
    durationSeconds: 40,
  },
];

function buildFullQuestionBank(): SeedQuestion[] {
  const result: SeedQuestion[] = [...curatedQuestions];

  const topics: Record<Stage, Array<{ q: string; opts: string[]; a: string; exp: string; dur?: number }>> = {
    EASY: [
      { q: 'Which HTML element defines the largest heading?', opts: ['<h6>', '<h1>', '<head>', '<title>'], a: '<h1>', exp: '<h1> represents the top-level heading.' },
      { q: 'Which SQL clause filters rows before grouping?', opts: ['HAVING', 'WHERE', 'ORDER BY', 'LIMIT'], a: 'WHERE', exp: 'WHERE filters individual rows before GROUP BY.' },
      { q: 'What does CSS stand for?', opts: ['Cascading Style Sheets', 'Computer Style Syntax', 'Creative Sheet System', 'Central Styling Service'], a: 'Cascading Style Sheets', exp: 'CSS styles HTML documents.' },
      { q: 'Which keyword declares a constant binding in JavaScript?', opts: ['var', 'let', 'const', 'static'], a: 'const', exp: 'const prevents reassignment of the binding.' },
      { q: 'Which protocol secures HTTP traffic with TLS?', opts: ['FTP', 'SSH', 'HTTPS', 'SMTP'], a: 'HTTPS', exp: 'HTTPS runs HTTP over TLS encryption.' },
    ],
    MEDIUM: [
      { q: 'Which HTTP method is defined as idempotent and typically replaces a resource?', opts: ['POST', 'PUT', 'PATCH', 'CONNECT'], a: 'PUT', exp: 'PUT replaces a target resource idempotently.' },
      { q: 'In TypeScript, what type forces narrowing before performing operations on it?', opts: ['any', 'unknown', 'never', 'object'], a: 'unknown', exp: 'unknown is the type-safe counterpart to any.' },
      { q: 'Which index structure is most commonly used in relational databases?', opts: ['B-Tree', 'Queue', 'Trie', 'Bloom filter'], a: 'B-Tree', exp: 'B-Trees support fast range and equality lookups.' },
      { q: 'Which algorithm finds the shortest path in a graph with non-negative weights?', opts: ['DFS', 'Dijkstra', 'Kruskal', 'Prim'], a: 'Dijkstra', exp: 'Dijkstra efficiently computes single-source shortest paths.' },
      { q: 'Which React hook persists a mutable value across renders without causing re-renders?', opts: ['useState', 'useRef', 'useMemo', 'useEffect'], a: 'useRef', exp: 'useRef holds a .current mutable container across renders.' },
    ],
    HARD: [
      { q: 'Which PostgreSQL isolation level strictly prevents all serialization anomalies?', opts: ['Read Uncommitted', 'Read Committed', 'Repeatable Read', 'Serializable'], a: 'Serializable', exp: 'Serializable emulates serial execution of transactions.' },
      { q: 'Which pattern isolates external API failures by stopping repeated failing calls temporarily?', opts: ['Circuit Breaker', 'Singleton', 'Observer', 'Factory'], a: 'Circuit Breaker', exp: 'Circuit Breaker trips open to protect failing dependencies.' },
      { q: 'What does an idempotency key guarantee in distributed payment/wallet APIs?', opts: ['Faster encryption', 'Safe retries without duplicate side effects', 'Automatic schema migration', 'Zero network latency'], a: 'Safe retries without duplicate side effects', exp: 'Repeated requests with the same key return the original outcome.' },
      { q: 'Which TLS handshake property ensures past sessions stay secret even if long-term keys leak later?', opts: ['CORS', 'Perfect Forward Secrecy', 'HSTS', 'Subresource Integrity'], a: 'Perfect Forward Secrecy', exp: 'Ephemeral key exchanges provide PFS.' },
      { q: 'Which Redis data structure is ideal for implementing a real-time leaderboard?', opts: ['List', 'Sorted Set (ZSET)', 'HyperLogLog', 'String'], a: 'Sorted Set (ZSET)', exp: 'ZSET maintains members ordered by score in O(log n).' },
    ],
    VERY_HARD: [
      { q: 'What is the worst-case time complexity of Quicksort without randomized pivot or introsort fallback?', opts: ['O(n)', 'O(n log n)', 'O(n^2)', 'O(log n)'], a: 'O(n^2)', exp: 'Repeated unbalanced partitions degrade Quicksort to O(n^2).' },
      { q: 'In distributed systems, which clock tracks causal "happens-before" ordering?', opts: ['NTP wall clock', 'Lamport / Vector clock', 'Unix epoch timer', 'CPU cycle counter'], a: 'Lamport / Vector clock', exp: 'Logical clocks capture causal ordering without synchronized wall clocks.' },
      { q: 'Which attack exploits the gap between checking a condition and acting on it?', opts: ['TOCTOU Race Condition', 'Clickjacking', 'CSRF', 'Open Redirect'], a: 'TOCTOU Race Condition', exp: 'Time-Of-Check to Time-Of-Use bugs let concurrent ops invalidate checks.' },
      { q: 'Which data structure probabilistically tests set membership with zero false negatives?', opts: ['HashMap', 'Bloom Filter', 'Red-Black Tree', 'Skip List'], a: 'Bloom Filter', exp: 'A Bloom filter may return false positives, never false negatives.' },
      { q: 'What does the Write-Ahead Log (WAL) guarantee in database storage engines?', opts: ['Query caching', 'Atomicity and Durability on crash recovery', 'Horizontal sharding', 'Automatic indexing'], a: 'Atomicity and Durability on crash recovery', exp: 'Changes are logged durably before modifying data pages.' },
    ],
    TRICK_OR_TREAT: [
      { q: 'TRICK! If a plane crashes right on the border of two countries, where do you bury the survivors?', opts: ['Country A', 'Country B', 'Nowhere — you do not bury survivors', 'Split evenly'], a: 'Nowhere — you do not bury survivors', exp: 'Survivors are alive!', dur: 25 },
      { q: 'TREAT! In a 4-option MCQ, using 50-50 on a 1000-credit question changes a correct answer return from 2000 to:', opts: ['1000', '1500', '1750', '500'], a: '1500', exp: 'Purchase (1000) + 50% of profit (500) = 1500.', dur: 35 },
      { q: 'TRICK! How many months in a calendar year have 28 days?', opts: ['1', '2', '6', '12'], a: '12', exp: 'Every single month has at least 28 days.', dur: 20 },
      { q: 'TRICK! You overtake the person in 2nd place in a race. What place are you in now?', opts: ['1st', '2nd', '3rd', '4th'], a: '2nd', exp: 'You took the 2nd-place runner’s spot.', dur: 25 },
      { q: 'TREAT! Which Big-O class grows slowest as n approaches infinity?', opts: ['O(n)', 'O(log n)', 'O(1)', 'O(n log n)'], a: 'O(1)', exp: 'Constant time O(1) does not grow with input size n.', dur: 30 },
    ],
  };

  for (const stage of Object.keys(STAGE_CONFIG) as Stage[]) {
    const existingCount = result.filter((q) => q.stage === stage).length;
    const needed = STAGE_CONFIG[stage].questionCount - existingCount;
    const bank = topics[stage];
    const baseAmount = STAGE_CONFIG[stage].defaultPurchaseAmount;

    for (let i = 0; i < needed; i++) {
      const template = bank[i % bank.length];
      const variantNum = Math.floor(i / bank.length) + 1;
      result.push({
        stage,
        type: stage === 'TRICK_OR_TREAT' && i % 5 === 4 ? 'MCQ' : 'MCQ',
        text: variantNum > 1 ? `[Set ${variantNum}] ${template.q}` : template.q,
        options: template.opts,
        correctAnswer: template.a,
        acceptedAnswers: [],
        explanation: template.exp,
        purchaseAmount: baseAmount + ((i % 3) * 50),
        durationSeconds:
          stage === 'TRICK_OR_TREAT' ? (template.dur ?? 45) : undefined,
      });
    }
  }

  return result;
}

export async function seedDatabaseIfEmpty(force = false): Promise<void> {
  const existingUsers = await UserModel.countDocuments();
  if (existingUsers > 0 && !force) {
    logger.info('Database already populated — skipping automatic seed');
    return;
  }

  logger.info('Seeding IQ Arena sample data (admin, 5 rooms, 5 handlers, teams, 150 questions)...');

  // 1. Admin
  const adminHash = await bcrypt.hash('Admin@1234', 10);
  const admin = await UserModel.findOneAndUpdate(
    { username: 'admin' },
    {
      username: 'admin',
      displayName: 'CDC Super Admin',
      passwordHash: adminHash,
      role: 'ADMIN',
      isActive: true,
    },
    { upsert: true, new: true },
  );

  // 2. Rooms & Handlers
  const handlerHash = await bcrypt.hash('Handler@1234', 10);
  const roomDefs = [
    { name: 'Alpha Arena', code: 'ROOM-A', handler: 'handler1' },
    { name: 'Beta Arena', code: 'ROOM-B', handler: 'handler2' },
    { name: 'Gamma Arena', code: 'ROOM-C', handler: 'handler3' },
    { name: 'Delta Arena', code: 'ROOM-D', handler: 'handler4' },
    { name: 'Epsilon Arena', code: 'ROOM-E', handler: 'handler5' },
  ];

  const createdRooms = [];
  for (const r of roomDefs) {
    const room = await RoomModel.findOneAndUpdate(
      { code: r.code },
      {
        name: r.name,
        code: r.code,
        defaultWalletBalance: DEFAULT_GAME_RULES.defaultWalletBalance,
        allowHandlerPause: true,
      },
      { upsert: true, new: true },
    );

    const handler = await UserModel.findOneAndUpdate(
      { username: r.handler },
      {
        username: r.handler,
        displayName: `Handler — ${r.name}`,
        passwordHash: handlerHash,
        role: 'HANDLER',
        assignedRoomId: room._id,
        isActive: true,
      },
      { upsert: true, new: true },
    );

    room.assignedHandlerId = handler._id;
    await room.save();
    createdRooms.push(room);
  }

  // 3. Questions (150 total across 5 stages) + sample chime audio stored in GridFS
  await ensureSampleAudioFile();
  const existingQuestions = await QuestionModel.countDocuments();
  if (existingQuestions === 0) {
    const fullBank = buildFullQuestionBank();
    await QuestionModel.insertMany(
      fullBank.map((q) => ({
        ...q,
        requiresManualReview: q.requiresManualReview ?? false,
        lifelines: { fiftyFifty: true, extraTime: true, skip: true },
        isActive: true,
      })),
    );
  }

  // 4. Sample Teams in Room A (+ 2 in Room B for isolation demo)
  const teamHash = await bcrypt.hash('Team@1234', 10);
  const teamDefs = [
    {
      username: 'team1',
      name: 'Byte Brawlers',
      room: createdRooms[0],
      members: ['Aarav', 'Diya'],
      logoUrl: '/images/team-logo-example.jpg',
      backgroundImageUrl: '/images/team-bg-example.jpg',
    },
    { username: 'team2', name: 'Quantum Coders', room: createdRooms[0], members: ['Rohan', 'Meera'] },
    { username: 'team3', name: 'Null Pointers', room: createdRooms[0], members: ['Kabir', 'Ananya'] },
    { username: 'team4', name: 'Cipher Squad', room: createdRooms[0], members: ['Vikram', 'Sneha'] },
    { username: 'team5', name: 'Algo Knights', room: createdRooms[0], members: ['Ishaan', 'Tara'] },
    { username: 'beta1', name: 'Beta Blazers', room: createdRooms[1], members: ['Neha', 'Arjun'] },
    { username: 'beta2', name: 'Beta Mavericks', room: createdRooms[1], members: ['Priya', 'Dev'] },
  ];

  for (const t of teamDefs) {
    let user = await UserModel.findOne({ username: t.username });
    if (!user) {
      user = await UserModel.create({
        username: t.username,
        displayName: t.name,
        passwordHash: teamHash,
        role: 'TEAM',
        assignedRoomId: t.room._id,
        isActive: true,
      });
    }
    let team = await TeamModel.findOne({ userId: user._id });
    if (!team) {
      team = await TeamModel.create({
        name: t.name,
        members: t.members,
        logoUrl: t.logoUrl,
        backgroundImageUrl: t.backgroundImageUrl,
        roomId: t.room._id,
        userId: user._id,
        isActive: true,
      });
      user.teamId = team._id;
      await user.save();
    }
  }

  // 5. Prepare Room A and Room B sessions automatically so demos start instantly
  for (const room of [createdRooms[0], createdRooms[1]]) {
    await prepareRoomSession(room._id.toString(), {
      id: admin._id.toString(),
      username: admin.username,
      role: 'ADMIN',
    });
  }

  logger.info('IQ Arena seed completed: 1 admin, 5 rooms, 5 handlers, 7 demo teams, 150 questions');
}
