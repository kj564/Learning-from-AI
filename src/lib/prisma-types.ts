/**
 * Row types for Prisma models, mirroring `prisma/schema.prisma`.
 *
 * Why this file exists: the generated Prisma client in this checkout is a
 * stub (`PrismaClient: any` — `prisma generate` cannot run in this sandbox
 * because the `@prisma/engines` postinstall binary download is blocked, see
 * P1 item 5 notes). Until the client is regenerated on a healthy dev
 * machine, `db.<model>.findMany()` etc. return `any`, so every call site
 * that maps over rows must annotate the shape explicitly. These interfaces
 * are copied field-for-field from the schema (scalar types mapped
 * String -> string, Int/Float -> number, Boolean -> boolean,
 * DateTime -> Date, `?` -> `| null`) so the annotations stay honest.
 *
 * When the client is regenerated, this file can be deleted and the
 * annotations replaced by the generated types.
 */

export interface AssistantRow {
  id: string;
  name: string;
  description: string;
  systemPrompt: string;
  model: string;
  tools: string;
  knowledgeIds: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface KnowledgeDocRow {
  id: string;
  title: string;
  source: string;
  content: string;
  tags: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ProjectRow {
  id: string;
  name: string;
  description: string;
  instructions: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface DocumentRow {
  id: string;
  projectId: string;
  name: string;
  type: string;
  content: string;
  language: string | null;
  updatedAt: Date;
}

export interface ConversationRow {
  id: string;
  title: string;
  model: string;
  assistantId: string | null;
  projectId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface MessageRow {
  id: string;
  conversationId: string;
  role: string;
  content: string;
  toolExecutions: string;
  attachments: string;
  images: string;
  webSearch: string | null;
  audioPath: string | null;
  sessionId: string | null;
  createdAt: Date;
}

export interface GeneratedImageRow {
  id: string;
  conversationId: string | null;
  messageId: string | null;
  prompt: string;
  size: string;
  path: string;
  width: number;
  height: number;
  createdAt: Date;
}

export interface AssetRow {
  id: string;
  kind: string;
  path: string;
  mime: string;
  size: number;
  createdAt: Date;
}

export interface SharedConversationRow {
  id: string;
  shareId: string;
  conversationId: string;
  title: string;
  messages: string;
  createdAt: Date;
}

export interface ApprovalRequestRow {
  id: string;
  toolName: string;
  toolUseId: string | null;
  argsJson: string;
  conversationId: string | null;
  tokenHash: string;
  status: string;
  expiresAt: Date;
  parentApprovalId: string | null;
  decidedBy: string | null;
  decidedAt: Date | null;
  executedAt: Date | null;
  resultJson: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ToolCallAuditRow {
  id: string;
  conversationId: string | null;
  sessionId: string | null;
  toolName: string;
  argsJson: string;
  status: string;
  durationMs: number;
  retries: number;
  errorMessage: string | null;
  resultTruncated: boolean;
  resultBytes: number;
  approvalId: string | null;
  validationError: string | null;
  workspaceId: string | null;
  requestedPath: string | null;
  resolvedPath: string | null;
  accessDecision: string | null;
  createdAt: Date;
}

export interface WorkspaceRow {
  id: string;
  userId: string;
  projectId: string | null;
  name: string;
  rootPath: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface WorkspaceFileRow {
  id: string;
  workspaceId: string;
  path: string;
  sniffedMimeType: string | null;
  mimeType: string | null;
  sizeBytes: number;
  checksum: string | null;
  status: string;
  quarantineReason: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface SandboxJobRow {
  id: string;
  workspaceId: string;
  conversationId: string | null;
  sessionId: string | null;
  toolName: string;
  argsJson: string;
  status: string;
  isolationTier: string;
  stdout: string;
  stderr: string;
  exitCode: number | null;
  errorMessage: string | null;
  startedAt: Date | null;
  finishedAt: Date | null;
  limitsJson: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface SubjectRow {
  id: string;
  userId: string;
  name: string;
  icon: string | null;
  iconColor: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface StudyNoteRow {
  id: string;
  userId: string;
  title: string;
  description: string | null;
  content: string | null;
  contentJson: string | null;
  status: string;
  studyMode: string;
  tone: string;
  sourceLanguage: string | null;
  generationLanguage: string | null;
  jobId: string | null;
  isPublic: boolean;
  isCensored: boolean;
  errorMessage: string | null;
  errorCode: string | null;
  canRetry: boolean;
  subjectId: string | null;
  folderId: string | null;
  totalChapters: number;
  flashcardCount: number;
  quizCount: number;
  fileIdsJson: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ChapterRow {
  id: string;
  noteId: string;
  order: number;
  title: string;
  content: string | null;
  sourcesJson: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface FlashcardRow {
  id: string;
  noteId: string;
  front: string;
  back: string;
  fsrsStateJson: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface QuizRow {
  id: string;
  noteId: string;
  title: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface QuizWithQuestionsRow extends QuizRow {
  questions: QuestionRow[];
}

export interface QuestionRow {
  id: string;
  quizId: string;
  order: number;
  type: string;
  question: string;
  optionsJson: string | null;
  answer: string;
  /** STAGED column (P1 SA+Exam): null until `prisma db push` runs. */
  keywordsJson: string | null;
  explanation: string | null;
  hint: string | null;
  difficulty: string;
  sourcesJson: string | null;
  xp: number;
  hintUsed: boolean;
  createdAt: Date;
}

export interface QuizAttemptRow {
  id: string;
  userId: string;
  quizId: string;
  score: number;
  correct: number;
  total: number;
  xpEarned: number;
  answersJson: string;
  createdAt: Date;
}

export interface ChatSessionRow {
  id: string;
  noteId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ChatMessageRow {
  id: string;
  sessionId: string;
  role: string;
  content: string;
  sourcesJson: string | null;
  createdAt: Date;
}

export interface ExamRow {
  id: string;
  userId: string;
  title: string;
  examType: string;
  status: string;
  subjectId: string | null;
  subjectIcon: string | null;
  subjectIconColor: string | null;
  paperCount: number;
  insightsCount: number;
  errorMessage: string | null;
  errorCode: string | null;
  failedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ExamPaperRow {
  id: string;
  examId: string;
  title: string | null;
  sourceNoteIdsJson: string;
  questionsJson: string;
  createdAt: Date;
}

export interface UserStreakRow {
  id: string;
  userId: string;
  currentStreak: number;
  longestStreak: number;
  lastActivityDate: Date | null;
  dailyGoalMinutes: number;
  todayMinutes: number;
  todayDate: Date | null;
  updatedAt: Date;
}

export interface XPEventRow {
  id: string;
  userId: string;
  amount: number;
  reason: string;
  metadataJson: string | null;
  createdAt: Date;
}

/** Row shape of `db.xPEvent.groupBy({ by: ['userId'], _sum: { amount: true } })`. */
export interface XPUserSumRow {
  userId: string;
  _sum: { amount: number | null };
}

export interface QuestRow {
  id: string;
  type: string;
  title: string;
  description: string;
  metric: string;
  targetCount: number;
  xpReward: number;
  startsAt: Date;
  endsAt: Date;
  isActive: boolean;
  createdAt: Date;
}

export interface UserQuestProgressRow {
  id: string;
  userId: string;
  questId: string;
  progress: number;
  completed: boolean;
  completedAt: Date | null;
  claimedXp: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface AchievementRow {
  id: string;
  category: string;
  tier: string;
  title: string;
  description: string;
  iconKey: string;
  metric: string;
  threshold: number;
  xpReward: number;
  createdAt: Date;
}

export interface UserAchievementRow {
  id: string;
  userId: string;
  achievementId: string;
  unlockedAt: Date;
  metadataJson: string | null;
}

export interface FolderRow {
  id: string;
  userId: string;
  name: string;
  color: string;
  icon: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface AffiliateCodeRow {
  id: string;
  userId: string;
  code: string;
  discountPercent: number;
  tier: string;
  active: boolean;
  totalConversions: number;
  totalEarnings: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface AffiliateConversionRow {
  id: string;
  affiliateId: string;
  referredUserId: string;
  plan: string;
  amount: number;
  commissionPercent: number;
  commissionAmount: number;
  status: string;
  convertedAt: Date;
}

export interface SubscriptionRow {
  id: string;
  userId: string;
  plan: string;
  status: string;
  notesUsed: number;
  chatsUsed: number;
  examsUsed: number;
  podcastSecondsUsed: number;
  notesResetDate: Date | null;
  chatResetDate: Date | null;
  examsResetDate: Date | null;
  podcastResetDate: Date | null;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  revenuecatId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface StudyDocumentRow {
  id: string;
  userId: string;
  filename: string;
  contentType: string;
  sizeBytes: number;
  storageKey: string;
  workspaceFileId: string | null;
  extractionStatus: string;
  extractedText: string | null;
  extractedChunksJson: string | null;
  durationSeconds: number | null;
  transcriptText: string | null;
  youtubeVideoId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface StudyJobRow {
  id: string;
  jobType: string;
  userId: string;
  noteId: string | null;
  quizId: string | null;
  flashcardId: string | null;
  examId: string | null;
  sessionId: string | null;
  documentId: string | null;
  status: string;
  progress: number;
  resultJson: string | null;
  errorMessage: string | null;
  startedAt: Date | null;
  finishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface MabarQuizRow {
  id: string;
  creatorId: string;
  source: string;
  sourceNoteId: string | null;
  versionId: string;
  title: string;
  subject: string | null;
  coverUrl: string | null;
  questionsJson: string;
  isPublic: boolean;
  playCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface MabarChallengeRow {
  id: string;
  code: string;
  quizId: string;
  quizVersionId: string;
  hostId: string;
  hostName: string;
  title: string;
  subject: string | null;
  coverUrl: string | null;
  questionCount: number;
  secondsPerQuestion: number;
  expiresAt: Date;
  createdAt: Date;
  entriesJson: string;
}

export interface MabarRunRow {
  id: string;
  challengeId: string;
  playerId: string;
  playerName: string;
  playerAvatar: string | null;
  token: string;
  currentIndex: number;
  total: number;
  score: number;
  streak: number;
  answersJson: string;
  done: boolean;
  startedAt: Date;
  completedAt: Date | null;
}

export interface MabarRoomRow {
  id: string;
  pin: string;
  quizId: string;
  quizVersionId: string;
  hostId: string;
  state: string;
  currentQuestionIndex: number;
  questionStartTime: Date | null;
  playersJson: string;
  ticket: string | null;
  expiresAt: Date;
  createdAt: Date;
}
