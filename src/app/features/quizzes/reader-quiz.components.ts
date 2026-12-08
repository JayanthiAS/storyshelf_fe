import { Component, Input, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { AuthService } from '../../core/auth/auth.service';
import { QuizService } from '../../core/services/quiz.service';
import { Role } from '../../core/models/enums.model';
import { PublicQuiz, QuizAttempt, QuizHistoryItem } from '../../core/models/quiz.model';
import {
  BreadcrumbComponent,
  EmptyStateComponent,
  GuruCardComponent,
  PaginationComponent,
  SpinnerComponent,
} from '../../shared/layout/layout.components';

function difficultyLabel(value: string): string {
  if (value === 'easy') return 'Easy';
  if (value === 'hard') return 'Hard';
  return 'Medium';
}

function timeLabel(minutes: number | null): string {
  return minutes ? `${minutes} min` : 'No time limit';
}

@Component({
  selector: 'app-book-quizzes',
  standalone: true,
  imports: [CommonModule, RouterLink, GuruCardComponent, SpinnerComponent],
  template: `
    @if (loading()) {
      <app-spinner />
    } @else if (unavailable()) {
      <app-guru-card title="Quizzes">
        <p class="text-muted mb-0">{{ unavailable() }}</p>
      </app-guru-card>
    } @else if (items().length) {
      <app-guru-card title="Quizzes">
        @if (locked) {
          <div class="alert alert-warning">
            This is a premium book. Subscribe to take its quizzes.
            <a routerLink="/pricing" class="alert-link ms-1">View plans</a>
          </div>
        }
        <div class="d-flex flex-column gap-3">
          @for (quiz of items(); track quiz._id) {
            <div class="border rounded p-3">
              <div class="d-flex justify-content-between gap-3 flex-wrap">
                <div>
                  <h3 class="h5 mb-1">{{ quiz.title }}</h3>
                  <p class="text-muted mb-0">
                    {{ label(quiz.difficulty) }} · {{ quiz.questionCount }} questions · {{ time(quiz.timeLimitMinutes) }} · Pass {{ quiz.passingPercent }}%
                  </p>
                  @if (quiz.bestScorePercent != null) {
                    <p class="mb-0 mt-2">Best score {{ quiz.bestScorePercent }}% · {{ quiz.passed ? 'Passed' : 'Not passed' }}</p>
                  }
                </div>
                <div class="align-self-center">
                  @if (locked) {
                    <a routerLink="/pricing" class="btn btn-sm btn-primary">Subscribe</a>
                  } @else if (!auth.isAuthenticated() || auth.isGuest()) {
                    <a class="btn btn-sm btn-primary" [routerLink]="['/login']" [queryParams]="{ returnUrl: takeUrl(quiz) }">Sign in</a>
                  } @else if (!auth.isEmailVerified()) {
                    <a routerLink="/verify-email" class="btn btn-sm btn-primary">Verify email</a>
                  } @else if (auth.currentUser()?.role !== readerRole) {
                    <span class="text-muted">Reader accounts can take this quiz.</span>
                  } @else {
                    <a class="btn btn-sm btn-primary" [routerLink]="takeUrl(quiz)">{{ actionLabel(quiz) }}</a>
                  }
                </div>
              </div>
            </div>
          }
        </div>
        @if (auth.isAuthenticated() && !auth.isGuest() && auth.currentUser()?.role === readerRole) {
          <a routerLink="/account/quizzes" class="d-inline-block mt-3">Quiz history</a>
        }
      </app-guru-card>
    }
  `,
})
export class BookQuizzesComponent implements OnInit {
  @Input({ required: true }) bookId = '';
  @Input() locked = false;

  private quizzes = inject(QuizService);
  auth = inject(AuthService);
  loading = signal(true);
  items = signal<PublicQuiz[]>([]);
  unavailable = signal('');
  readerRole = Role.User;
  label = difficultyLabel;
  time = timeLabel;

  ngOnInit(): void {
    this.quizzes.listForBook(this.bookId).subscribe({
      next: (page) => {
        this.items.set(page.items);
        this.loading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        const code = err.error?.code as string | undefined;
        if (code === 'BOOK_UNAVAILABLE') this.unavailable.set('Quizzes are not available for this book.');
        else if (code === 'BOOK_NOT_RELEASED') this.unavailable.set('Quizzes open when this book is released.');
        this.loading.set(false);
      },
    });
  }

  takeUrl(quiz: PublicQuiz): string {
    return `/books/${this.bookId}/quizzes/${quiz._id}`;
  }

  actionLabel(quiz: PublicQuiz): string {
    if (quiz.openAttemptId) {
      if (quiz.openExpiresAt && new Date(quiz.openExpiresAt).getTime() <= Date.now()) return 'View result';
      return 'Resume';
    }
    return quiz.bestScorePercent == null ? 'Start' : 'Retake';
  }
}

@Component({
  selector: 'app-quiz-take',
  standalone: true,
  imports: [CommonModule, RouterLink, GuruCardComponent, SpinnerComponent, BreadcrumbComponent],
  template: `
    @if (loading()) {
      <app-spinner />
    } @else if (locked()) {
      <app-breadcrumb [items]="[{ label: 'Books', link: '/books' }, { label: 'Quiz' }]" />
      <app-guru-card title="Premium quiz">
        <p>This quiz is on a premium book. Subscribe to start it.</p>
        <a routerLink="/pricing" class="btn btn-primary">View plans</a>
      </app-guru-card>
    } @else if (error()) {
      <app-breadcrumb [items]="[{ label: 'Books', link: '/books' }, { label: 'Quiz' }]" />
      <app-guru-card title="Quiz">
        <p class="mb-3">{{ error() }}</p>
        <a routerLink="/books" class="btn btn-outline-primary">Back to books</a>
      </app-guru-card>
    } @else if (attempt()) {
      <app-breadcrumb [items]="[{ label: 'Books', link: '/books' }, { label: attempt()!.bookTitle, link: '/books/' + attempt()!.bookId }, { label: attempt()!.quizTitle }]" />
      @if (attempt()!.status === 'in_progress') {
        <div class="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
          <h2 class="h4 mb-0">{{ attempt()!.quizTitle }}</h2>
          <div class="text-muted">
            @if (attempt()!.expiresAt) { Time left {{ remaining() || '—' }} } @else { No time limit }
            @if (saving()) { · Saving }
          </div>
        </div>
        <app-guru-card title="Questions">
          @for (question of attempt()!.questions; track question.questionId) {
            <fieldset class="mb-4">
              <legend class="h6">{{ question.order + 1 }}. {{ question.prompt }}</legend>
              @for (option of question.options; track option.id) {
                <div class="form-check">
                  <input
                    class="form-check-input"
                    type="radio"
                    [name]="question.questionId"
                    [id]="question.questionId + option.id"
                    [checked]="selected(question.questionId) === option.id"
                    [disabled]="submitting()"
                    (change)="choose(question.questionId, option.id)"
                  />
                  <label class="form-check-label" [for]="question.questionId + option.id">{{ option.text }}</label>
                </div>
              }
            </fieldset>
          }
          <button class="btn btn-primary" type="button" [disabled]="submitting()" (click)="submit()">
            {{ submitting() ? 'Submitting' : 'Submit quiz' }}
          </button>
          <p class="text-muted mt-2 mb-0">Unanswered questions are marked wrong. Pass mark {{ attempt()!.passingPercent }}%.</p>
        </app-guru-card>
      } @else {
        <app-guru-card [title]="attempt()!.quizTitle">
          <p class="display-6 mb-1">{{ attempt()!.scorePercent }}%</p>
          <p class="mb-1">{{ attempt()!.passed ? 'Passed' : 'Not passed' }} · {{ attempt()!.correctCount }} / {{ attempt()!.totalCount }} correct · Pass mark {{ attempt()!.passingPercent }}%</p>
          @if (attempt()!.status === 'expired') {
            <p class="text-muted">Time ran out. Answers saved before the deadline were scored.</p>
          }
          <button class="btn btn-outline-primary" type="button" (click)="retake()">Retake</button>
        </app-guru-card>
        <div class="mt-3">
          @for (question of attempt()!.questions; track question.questionId) {
            <app-guru-card [title]="(question.order + 1) + '. ' + question.prompt">
              @for (option of question.options; track option.id) {
                <p class="mb-1" [class.text-success]="option.id === question.correctOptionId" [class.fw-semibold]="option.id === selected(question.questionId) || option.id === question.correctOptionId">
                  {{ option.text }}
                  @if (option.id === selected(question.questionId)) { <span class="text-body">(your answer)</span> }
                  @if (option.id === question.correctOptionId) { <span>(correct)</span> }
                </p>
              }
              @if (!selected(question.questionId)) {
                <p class="text-muted mb-1">No answer</p>
              }
              @if (question.explanation) {
                <p class="mb-0 mt-2">{{ question.explanation }}</p>
              }
            </app-guru-card>
          }
        </div>
      }
    }
  `,
})
export class QuizTakeComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private quizzes = inject(QuizService);
  private auth = inject(AuthService);
  loading = signal(true);
  locked = signal(false);
  error = signal('');
  attempt = signal<QuizAttempt | null>(null);
  answers = signal<Record<string, string | null>>({});
  saving = signal(false);
  submitting = signal(false);
  remaining = signal('');
  private clock?: ReturnType<typeof setInterval>;
  private saveVersion = 0;
  private closing = false;

  ngOnInit(): void {
    if (this.auth.currentUser()?.role !== Role.User) {
      this.error.set('Quizzes are for reader accounts.');
      this.loading.set(false);
      return;
    }
    const attemptId = this.route.snapshot.queryParamMap.get('attempt');
    if (attemptId) this.loadAttempt(attemptId);
    else this.start();
  }

  ngOnDestroy(): void {
    if (this.clock) clearInterval(this.clock);
  }

  selected(questionId: string): string | null {
    return this.answers()[questionId] ?? null;
  }

  choose(questionId: string, optionId: string): void {
    if (this.attempt()?.status !== 'in_progress' || this.submitting()) return;
    this.answers.update((current) => ({ ...current, [questionId]: optionId }));
    this.persist();
  }

  submit(): void {
    const current = this.attempt();
    if (!current || current.status !== 'in_progress' || this.submitting()) return;
    this.submitting.set(true);
    this.closing = true;
    this.quizzes.submit(current.quizId, current._id, this.payload()).subscribe({
      next: (attempt) => {
        this.submitting.set(false);
        this.show(attempt);
        void this.router.navigate([], {
          relativeTo: this.route,
          queryParams: { attempt: attempt._id },
          replaceUrl: true,
        });
      },
      error: (err: HttpErrorResponse) => {
        this.submitting.set(false);
        this.closing = false;
        if (err.error?.code === 'QUIZ_EXPIRED') this.loadAttempt(current._id);
      },
    });
  }

  retake(): void {
    this.closing = false;
    this.loading.set(true);
    void this.router.navigate([], { relativeTo: this.route, queryParams: {}, replaceUrl: true });
    this.start();
  }

  private start(): void {
    const quizId = this.route.snapshot.paramMap.get('quizId') ?? '';
    this.quizzes.start(quizId).subscribe({
      next: (attempt) => {
        this.show(attempt);
        this.loading.set(false);
      },
      error: (err: HttpErrorResponse) => this.fail(err),
    });
  }

  private loadAttempt(attemptId: string): void {
    const quizId = this.route.snapshot.paramMap.get('quizId') ?? '';
    this.quizzes.getAttempt(quizId, attemptId).subscribe({
      next: (attempt) => {
        this.show(attempt);
        this.loading.set(false);
      },
      error: (err: HttpErrorResponse) => this.fail(err),
    });
  }

  private show(attempt: QuizAttempt): void {
    this.attempt.set(attempt);
    const selected: Record<string, string | null> = {};
    for (const answer of attempt.answers) selected[answer.questionId] = answer.selectedOptionId;
    this.answers.set(selected);
    this.watchClock();
  }

  private persist(): void {
    const current = this.attempt();
    if (!current || current.status !== 'in_progress') return;
    const version = ++this.saveVersion;
    this.saving.set(true);
    this.quizzes.save(current.quizId, current._id, this.payload()).subscribe({
      next: () => {
        if (version === this.saveVersion) this.saving.set(false);
      },
      error: (err: HttpErrorResponse) => {
        if (version !== this.saveVersion) return;
        this.saving.set(false);
        if (err.error?.code === 'QUIZ_EXPIRED') this.loadAttempt(current._id);
      },
    });
  }

  private payload() {
    const current = this.attempt();
    if (!current) return [];
    return current.questions.map((question) => ({
      questionId: question.questionId,
      selectedOptionId: this.answers()[question.questionId] ?? null,
    }));
  }

  private watchClock(): void {
    if (this.clock) clearInterval(this.clock);
    const current = this.attempt();
    if (!current?.expiresAt || current.status !== 'in_progress') {
      this.remaining.set('');
      return;
    }
    const expiresAt = current.expiresAt;
    const tick = () => {
      const ms = new Date(expiresAt).getTime() - Date.now();
      if (ms <= 0) {
        this.remaining.set('0:00');
        if (this.clock) clearInterval(this.clock);
        if (!this.closing) this.submit();
        return;
      }
      const total = Math.ceil(ms / 1000);
      const minutes = Math.floor(total / 60);
      const seconds = total % 60;
      this.remaining.set(`${minutes}:${seconds.toString().padStart(2, '0')}`);
    };
    tick();
    this.clock = setInterval(tick, 1000);
  }

  private fail(err: HttpErrorResponse): void {
    const code = err.error?.code as string | undefined;
    if (code === 'BOOK_LOCKED' || code === 'SUBSCRIPTION_REQUIRED') this.locked.set(true);
    else this.error.set(err.error?.message || 'Could not open this quiz.');
    this.loading.set(false);
  }
}

@Component({
  selector: 'app-quiz-history',
  standalone: true,
  imports: [CommonModule, RouterLink, GuruCardComponent, SpinnerComponent, EmptyStateComponent, PaginationComponent, BreadcrumbComponent],
  template: `
    <app-breadcrumb [items]="[{ label: 'Account', link: '/account' }, { label: 'Quiz history' }]" />
    <h2 class="mb-4">Quiz history</h2>
    @if (loading()) {
      <app-spinner />
    } @else if (error()) {
      <app-guru-card title="Quiz history"><p class="mb-0">{{ error() }}</p></app-guru-card>
    } @else if (!items().length) {
      <app-empty-state message="You have not taken a quiz yet." actionLabel="Browse books" (action)="router.navigate(['/books'])" />
    } @else {
      <app-guru-card title="Attempts">
        <table class="table mb-0">
          <thead>
            <tr><th>Quiz</th><th>Book</th><th>When</th><th>Score</th><th></th></tr>
          </thead>
          <tbody>
            @for (item of items(); track item._id) {
              <tr>
                <td>{{ item.quizTitle }}<div class="text-muted small">{{ label(item.difficulty) }}</div></td>
                <td><a [routerLink]="['/books', item.bookId]">{{ item.bookTitle }}</a></td>
                <td>{{ when(item) }}<div class="text-muted small">{{ statusLabel(item.status) }}</div></td>
                <td>
                  @if (item.scorePercent == null) { — }
                  @else { {{ item.scorePercent }}% · {{ item.passed ? 'Passed' : 'Not passed' }} }
                </td>
                <td><a [routerLink]="link(item)" [queryParams]="query(item)">{{ item.status === 'in_progress' ? 'Resume' : 'Review' }}</a></td>
              </tr>
            }
          </tbody>
        </table>
      </app-guru-card>
      <app-pagination [page]="page()" [totalPages]="totalPages()" (pageChange)="onPage($event)" />
    }
  `,
})
export class QuizHistoryComponent implements OnInit {
  private quizzes = inject(QuizService);
  router = inject(Router);
  loading = signal(true);
  error = signal('');
  items = signal<QuizHistoryItem[]>([]);
  page = signal(1);
  totalPages = signal(1);
  label = difficultyLabel;

  ngOnInit(): void {
    this.load();
  }

  onPage(page: number): void {
    this.page.set(page);
    this.load();
  }

  when(item: { submittedAt: string | null; startedAt: string }): string {
    const value = item.submittedAt || item.startedAt;
    return new Date(value).toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  }

  statusLabel(status: string): string {
    if (status === 'expired') return 'Time expired';
    if (status === 'in_progress') return 'In progress';
    return 'Submitted';
  }

  link(item: { bookId: string; quizId: string }): string {
    return `/books/${item.bookId}/quizzes/${item.quizId}`;
  }

  query(item: { _id: string; status: string }): { attempt?: string } {
    return item.status === 'in_progress' ? {} : { attempt: item._id };
  }

  private load(): void {
    this.loading.set(true);
    this.quizzes.history({ page: this.page(), limit: 20 }).subscribe({
      next: (result) => {
        this.items.set(result.items);
        this.totalPages.set(result.meta.totalPages);
        this.loading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.error.set(err.error?.message || 'Could not load quiz history.');
        this.loading.set(false);
      },
    });
  }
}
