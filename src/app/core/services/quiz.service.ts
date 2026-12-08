import { Injectable, inject } from '@angular/core';
import { ApiService } from '../http/api.service';
import { QueryParams } from '../models/api.model';
import {
  PublicQuiz,
  QuestionWrite,
  QuizAttempt,
  QuizHistoryItem,
  QuizScope,
  QuizSettings,
  QuizStats,
  StaffQuestion,
  StaffQuiz,
} from '../models/quiz.model';

@Injectable({ providedIn: 'root' })
export class QuizService {
  private readonly api = inject(ApiService);

  listForBook(bookId: string) {
    return this.api.get<{ items: PublicQuiz[] }>(`/books/${bookId}/quizzes`);
  }

  start(quizId: string) {
    return this.api.post<QuizAttempt>(`/quizzes/${quizId}/attempts`, {});
  }

  getAttempt(quizId: string, attemptId: string) {
    return this.api.get<QuizAttempt>(`/quizzes/${quizId}/attempts/${attemptId}`);
  }

  save(quizId: string, attemptId: string, answers: { questionId: string; selectedOptionId: string | null }[]) {
    return this.api.patch<QuizAttempt>(`/quizzes/${quizId}/attempts/${attemptId}`, { answers });
  }

  submit(quizId: string, attemptId: string, answers: { questionId: string; selectedOptionId: string | null }[]) {
    return this.api.post<QuizAttempt>(`/quizzes/${quizId}/attempts/${attemptId}/submit`, { answers });
  }

  history(params?: QueryParams) {
    return this.api.getPaginated<QuizHistoryItem>('/me/quiz-attempts', params);
  }

  staffList(scope: QuizScope, params?: QueryParams) {
    return this.api.getPaginated<StaffQuiz>(`${this.root(scope)}/quizzes`, params);
  }

  staffGet(scope: QuizScope, id: string) {
    return this.api.get<StaffQuiz>(`${this.root(scope)}/quizzes/${id}`);
  }

  create(scope: QuizScope, bookId: string, body: QuizSettings) {
    return this.api.post<StaffQuiz>(`${this.root(scope)}/books/${bookId}/quizzes`, body);
  }

  update(scope: QuizScope, id: string, body: QuizSettings) {
    return this.api.patch<StaffQuiz>(`${this.root(scope)}/quizzes/${id}`, body);
  }

  remove(scope: QuizScope, id: string) {
    return this.api.delete<{ deleted: boolean }>(`${this.root(scope)}/quizzes/${id}`);
  }

  publish(scope: QuizScope, id: string) {
    return this.api.post<StaffQuiz>(`${this.root(scope)}/quizzes/${id}/publish`, {});
  }

  unpublish(scope: QuizScope, id: string) {
    return this.api.post<StaffQuiz>(`${this.root(scope)}/quizzes/${id}/unpublish`, {});
  }

  stats(scope: QuizScope, id: string) {
    return this.api.get<QuizStats>(`${this.root(scope)}/quizzes/${id}/stats`);
  }

  addQuestion(scope: QuizScope, quizId: string, body: QuestionWrite) {
    return this.api.post<StaffQuestion>(`${this.root(scope)}/quizzes/${quizId}/questions`, body);
  }

  updateQuestion(scope: QuizScope, quizId: string, questionId: string, body: QuestionWrite) {
    return this.api.patch<StaffQuestion>(`${this.root(scope)}/quizzes/${quizId}/questions/${questionId}`, body);
  }

  removeQuestion(scope: QuizScope, quizId: string, questionId: string) {
    return this.api.delete<{ deleted: boolean }>(`${this.root(scope)}/quizzes/${quizId}/questions/${questionId}`);
  }

  reorder(scope: QuizScope, quizId: string, questionIds: string[]) {
    return this.api.put<StaffQuestion[]>(`${this.root(scope)}/quizzes/${quizId}/questions/reorder`, { questionIds });
  }

  private root(scope: QuizScope) {
    return scope === 'admin' ? '/admin' : '/publisher';
  }
}
