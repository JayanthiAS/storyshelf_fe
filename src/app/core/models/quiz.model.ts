export type QuizDifficulty = 'easy' | 'medium' | 'hard';
export type QuizStatus = 'draft' | 'published';
export type QuestionType = 'mcq' | 'true_false';
export type AttemptStatus = 'in_progress' | 'submitted' | 'expired';

export interface QuizOption {
  id: string;
  text: string;
}

export interface PublicQuiz {
  _id: string;
  title: string;
  difficulty: QuizDifficulty;
  timeLimitMinutes: number | null;
  passingPercent: number;
  questionCount: number;
  bestScorePercent: number | null;
  passed: boolean | null;
  openAttemptId: string | null;
  openExpiresAt: string | null;
}

export interface AttemptQuestion {
  questionId: string;
  prompt: string;
  type: QuestionType;
  order: number;
  options: QuizOption[];
  correctOptionId?: string;
  explanation?: string;
}

export interface QuizAttempt {
  _id: string;
  quizId: string;
  bookId: string;
  quizTitle: string;
  bookTitle: string;
  difficulty: QuizDifficulty;
  status: AttemptStatus;
  startedAt: string;
  expiresAt: string | null;
  submittedAt: string | null;
  timeLimitMinutes: number | null;
  passingPercent: number;
  scorePercent: number | null;
  correctCount: number | null;
  totalCount: number;
  passed: boolean | null;
  questions: AttemptQuestion[];
  answers: { questionId: string; selectedOptionId: string | null }[];
}

export interface QuizHistoryItem {
  _id: string;
  quizId: string;
  bookId: string;
  quizTitle: string;
  bookTitle: string;
  difficulty: QuizDifficulty;
  status: AttemptStatus;
  scorePercent: number | null;
  passed: boolean | null;
  correctCount: number | null;
  totalCount: number;
  startedAt: string;
  submittedAt: string | null;
}

export interface QuizStats {
  attempts: number;
  uniqueReaders: number;
  averageScore: number;
  passRate: number;
}

export interface StaffQuestion {
  _id: string;
  prompt: string;
  type: QuestionType;
  options: QuizOption[];
  correctOptionId: string;
  explanation: string;
  order: number;
}

export interface StaffQuiz {
  _id: string;
  bookId: string;
  bookTitle: string;
  title: string;
  difficulty: QuizDifficulty;
  timeLimitMinutes: number | null;
  passingPercent: number;
  status: QuizStatus;
  questionCount: number;
  createdAt: string;
  stats: QuizStats;
  questions?: StaffQuestion[];
}

export interface QuizSettings {
  title: string;
  difficulty: QuizDifficulty;
  timeLimitMinutes: number | null;
  passingPercent: number;
}

export interface QuestionWrite {
  prompt: string;
  type: QuestionType;
  correctIndex: number;
  explanation?: string;
  options?: { text: string }[];
}

export type QuizScope = 'admin' | 'publisher';
