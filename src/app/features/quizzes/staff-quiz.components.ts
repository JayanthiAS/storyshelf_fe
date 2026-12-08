import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { BookService } from '../../core/services/catalog.service';
import { PublisherBookService, PublisherService } from '../../core/services/publisher.service';
import { QuizService } from '../../core/services/quiz.service';
import { QuestionType, QuizDifficulty, QuizScope, StaffQuestion, StaffQuiz } from '../../core/models/quiz.model';
import { EmptyStateComponent, GuruCardComponent, PaginationComponent, SpinnerComponent } from '../../shared/layout/layout.components';
import { ToastService } from '../../shared/services/toast.service';

interface QuestionDraft {
  prompt: string;
  type: QuestionType;
  options: string[];
  correctIndex: number;
  explanation: string;
}

function difficultyLabel(value: string): string {
  if (value === 'easy') return 'Easy';
  if (value === 'hard') return 'Hard';
  return 'Medium';
}

@Component({
  selector: 'app-staff-quizzes',
  standalone: true,
  imports: [CommonModule, RouterLink, GuruCardComponent, SpinnerComponent, EmptyStateComponent, PaginationComponent],
  template: `
    <div class="d-flex justify-content-between align-items-center mb-3">
      <h2 class="mb-0">Quizzes</h2>
      @if (canWrite()) {
        <a [routerLink]="[base, 'new']" class="btn btn-primary">New quiz</a>
      }
    </div>
    @if (writeHint()) { <p class="text-muted">{{ writeHint() }}</p> }
    @if (loading()) { <app-spinner /> } @else if (!items().length) {
      <app-empty-state message="No quizzes yet." />
    } @else {
      <app-guru-card title="Book quizzes">
        <table class="table mb-0">
          <thead>
            <tr><th>Quiz</th><th>Book</th><th>Difficulty</th><th>Questions</th><th>Status</th><th>Attempts</th><th>Average</th><th>Pass rate</th></tr>
          </thead>
          <tbody>
            @for (quiz of items(); track quiz._id) {
              <tr>
                <td><a [routerLink]="[base, quiz._id]">{{ quiz.title }}</a></td>
                <td>{{ quiz.bookTitle }}</td>
                <td>{{ label(quiz.difficulty) }}</td>
                <td>{{ quiz.questionCount }}</td>
                <td>{{ quiz.status === 'published' ? 'Published' : 'Draft' }}</td>
                <td>{{ quiz.stats.attempts }}</td>
                <td>{{ quiz.stats.averageScore }}%</td>
                <td>{{ quiz.stats.passRate }}%</td>
              </tr>
            }
          </tbody>
        </table>
      </app-guru-card>
      <app-pagination [page]="page()" [totalPages]="totalPages()" (pageChange)="onPage($event)" />
    }
  `,
})
export class StaffQuizzesComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private quizzes = inject(QuizService);
  private publishers = inject(PublisherService);
  scope: QuizScope = 'admin';
  base = '/admin/quizzes';
  loading = signal(true);
  items = signal<StaffQuiz[]>([]);
  page = signal(1);
  totalPages = signal(1);
  canWrite = signal(true);
  writeHint = signal('');
  label = difficultyLabel;

  ngOnInit(): void {
    this.scope = this.route.snapshot.data['scope'] === 'publisher' ? 'publisher' : 'admin';
    this.base = this.scope === 'admin' ? '/admin/quizzes' : '/publisher/quizzes';
    if (this.scope === 'publisher') {
      this.publishers.me().subscribe((session) => this.applyAccess(session.membership?.orgRole, session.organization?.status));
    }
    this.load();
  }

  onPage(page: number): void {
    this.page.set(page);
    this.load();
  }

  private applyAccess(role?: string, status?: string): void {
    const viewer = role === 'viewer';
    const suspended = status === 'suspended';
    this.canWrite.set(!viewer && !suspended);
    if (viewer) this.writeHint.set('Viewers can look at quizzes but cannot change them.');
    else if (suspended) this.writeHint.set('This house is suspended. Changes are paused.');
  }

  private load(): void {
    this.loading.set(true);
    this.quizzes.staffList(this.scope, { page: this.page(), limit: 20 }).subscribe({
      next: (result) => {
        this.items.set(result.items);
        this.totalPages.set(result.meta.totalPages);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }
}

@Component({
  selector: 'app-staff-quiz-editor',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, GuruCardComponent, SpinnerComponent],
  template: `
    <a [routerLink]="base" class="d-inline-block mb-3">Back to quizzes</a>
    @if (writeHint()) { <p class="text-muted">{{ writeHint() }}</p> }
    @if (loading()) { <app-spinner /> } @else if (creating()) {
      <app-guru-card title="New quiz">
        <form [formGroup]="settings" (ngSubmit)="create()">
          <div class="mb-3">
            <label class="form-label" for="quiz-book">Book</label>
            @if (scope === 'admin') {
              <input class="form-control mb-2" placeholder="Search books" (input)="searchBooks($event)" />
            }
            <select id="quiz-book" class="form-select" [value]="bookId()" (change)="bookId.set($any($event.target).value)">
              <option value="">Choose a book</option>
              @for (book of books(); track book.id) {
                <option [value]="book.id">{{ book.title }}</option>
              }
            </select>
          </div>
          <ng-container *ngTemplateOutlet="settingsFields" />
          <button class="btn btn-primary" [disabled]="saving() || !canWrite()">Create quiz</button>
        </form>
      </app-guru-card>
    } @else if (quiz()) {
      <div class="d-flex justify-content-between align-items-start gap-3 mb-3 flex-wrap">
        <div>
          <h2 class="h3 mb-1">{{ quiz()!.title }}</h2>
          <p class="text-muted mb-0">{{ quiz()!.bookTitle }} · {{ quiz()!.status === 'published' ? 'Published' : 'Draft' }}</p>
        </div>
        <div class="d-flex gap-2">
          @if (canWrite() && quiz()!.status === 'draft') {
            <button class="btn btn-success" type="button" (click)="publish()">Publish</button>
          }
          @if (canWrite() && quiz()!.status === 'published') {
            <button class="btn btn-outline-secondary" type="button" (click)="unpublish()">Unpublish</button>
          }
          @if (canWrite()) {
            <button class="btn btn-outline-danger" type="button" (click)="remove()">Delete</button>
          }
        </div>
      </div>
      <div class="row g-3 mb-3">
        <div class="col-6 col-md-3"><div class="card"><div class="card-body"><div class="text-muted">Attempts</div><strong>{{ quiz()!.stats.attempts }}</strong></div></div></div>
        <div class="col-6 col-md-3"><div class="card"><div class="card-body"><div class="text-muted">Readers</div><strong>{{ quiz()!.stats.uniqueReaders }}</strong></div></div></div>
        <div class="col-6 col-md-3"><div class="card"><div class="card-body"><div class="text-muted">Average</div><strong>{{ quiz()!.stats.averageScore }}%</strong></div></div></div>
        <div class="col-6 col-md-3"><div class="card"><div class="card-body"><div class="text-muted">Pass rate</div><strong>{{ quiz()!.stats.passRate }}%</strong></div></div></div>
      </div>
      <app-guru-card title="Settings">
        <form [formGroup]="settings" (ngSubmit)="saveSettings()">
          <ng-container *ngTemplateOutlet="settingsFields" />
          @if (canWrite()) { <button class="btn btn-primary" [disabled]="saving()">Save settings</button> }
        </form>
      </app-guru-card>
      <div class="mt-3">
        <app-guru-card title="Questions">
          @if (!questions().length) { <p class="text-muted">Add at least one question before publishing.</p> }
          @for (question of questions(); track question._id; let index = $index) {
            <div class="border rounded p-3 mb-3">
              <div class="d-flex justify-content-between gap-2">
                <div>
                  <strong>{{ index + 1 }}. {{ question.prompt }}</strong>
                  <div class="text-muted small">{{ question.type === 'true_false' ? 'True / False' : 'Multiple choice' }}</div>
                </div>
                @if (canWrite()) {
                  <div class="d-flex gap-1">
                    <button class="btn btn-sm btn-outline-secondary" type="button" (click)="move(index, -1)" [disabled]="index === 0">Up</button>
                    <button class="btn btn-sm btn-outline-secondary" type="button" (click)="move(index, 1)" [disabled]="index === questions().length - 1">Down</button>
                    <button class="btn btn-sm btn-outline-primary" type="button" (click)="editQuestion(question)">Edit</button>
                    <button class="btn btn-sm btn-outline-danger" type="button" (click)="removeQuestion(question)">Delete</button>
                  </div>
                }
              </div>
              <ul class="mb-0 mt-2">
                @for (option of question.options; track option.id) {
                  <li [class.fw-semibold]="option.id === question.correctOptionId">{{ option.text }}</li>
                }
              </ul>
              @if (question.explanation) { <p class="mb-0 mt-2 text-muted">{{ question.explanation }}</p> }
            </div>
          }
          @if (canWrite() && !draft()) {
            <button class="btn btn-outline-primary" type="button" (click)="beginQuestion()">Add question</button>
          }
          @if (draft(); as currentDraft) {
            <form class="border rounded p-3 mt-3" (ngSubmit)="saveQuestion()">
              <h3 class="h6">{{ editingId() ? 'Edit question' : 'New question' }}</h3>
              <div class="mb-3">
                <label class="form-label">Type</label>
                <select class="form-select" [value]="currentDraft.type" (change)="setType($any($event.target).value)">
                  <option value="mcq">Multiple choice</option>
                  <option value="true_false">True / False</option>
                </select>
              </div>
              <div class="mb-3">
                <label class="form-label">Question</label>
                <textarea class="form-control" rows="3" [value]="currentDraft.prompt" (input)="patchDraft({ prompt: $any($event.target).value })"></textarea>
              </div>
              @if (currentDraft.type === 'true_false') {
                <div class="mb-3">
                  <label class="form-check me-3">
                    <input class="form-check-input" type="radio" name="tf" [checked]="currentDraft.correctIndex === 0" (change)="patchDraft({ correctIndex: 0 })" />
                    True
                  </label>
                  <label class="form-check">
                    <input class="form-check-input" type="radio" name="tf" [checked]="currentDraft.correctIndex === 1" (change)="patchDraft({ correctIndex: 1 })" />
                    False
                  </label>
                </div>
              } @else {
                @for (option of currentDraft.options; track $index) {
                  <div class="input-group mb-2">
                    <div class="input-group-text">
                      <input type="radio" name="correct" [checked]="currentDraft.correctIndex === $index" (change)="patchDraft({ correctIndex: $index })" aria-label="Correct choice" />
                    </div>
                    <input class="form-control" [value]="option" (input)="setOption($index, $any($event.target).value)" />
                    <button class="btn btn-outline-secondary" type="button" (click)="removeOption($index)" [disabled]="currentDraft.options.length <= 2">Remove</button>
                  </div>
                }
                <button class="btn btn-sm btn-outline-secondary mb-3" type="button" (click)="addOption()" [disabled]="currentDraft.options.length >= 6">Add choice</button>
              }
              <div class="mb-3">
                <label class="form-label">Explanation <span class="text-muted">(optional, shown after submit)</span></label>
                <textarea class="form-control" rows="2" [value]="currentDraft.explanation" (input)="patchDraft({ explanation: $any($event.target).value })"></textarea>
              </div>
              <div class="d-flex gap-2">
                <button class="btn btn-primary" [disabled]="saving()">Save question</button>
                <button class="btn btn-outline-secondary" type="button" (click)="draft.set(null)">Cancel</button>
              </div>
            </form>
          }
        </app-guru-card>
      </div>
    }
    <ng-template #settingsFields>
      <div class="mb-3">
        <label class="form-label">Title</label>
        <input class="form-control" formControlName="title" maxlength="200" [readOnly]="!canWrite()" />
      </div>
      <div class="row">
        <div class="col-md-4 mb-3">
          <label class="form-label">Difficulty</label>
          <select class="form-select" formControlName="difficulty" [disabled]="!canWrite()">
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </select>
        </div>
        <div class="col-md-4 mb-3">
          <label class="form-label">Time limit (minutes)</label>
          <input class="form-control" type="number" min="1" max="180" formControlName="timeLimitMinutes" placeholder="Empty for no limit" [readOnly]="!canWrite()" />
        </div>
        <div class="col-md-4 mb-3">
          <label class="form-label">Passing mark (%)</label>
          <input class="form-control" type="number" min="1" max="100" formControlName="passingPercent" [readOnly]="!canWrite()" />
        </div>
      </div>
    </ng-template>
  `,
})
export class StaffQuizEditorComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private fb = inject(FormBuilder);
  private quizzes = inject(QuizService);
  private publishers = inject(PublisherService);
  private bookService = inject(BookService);
  private publisherBooks = inject(PublisherBookService);
  private toast = inject(ToastService);

  scope: QuizScope = 'admin';
  base = '/admin/quizzes';
  loading = signal(true);
  saving = signal(false);
  creating = signal(false);
  canWrite = signal(true);
  writeHint = signal('');
  quiz = signal<StaffQuiz | null>(null);
  books = signal<{ id: string; title: string }[]>([]);
  bookId = signal('');
  draft = signal<QuestionDraft | null>(null);
  editingId = signal<string | null>(null);
  settings = this.fb.nonNullable.group({
    title: ['', [Validators.required, Validators.maxLength(200)]],
    difficulty: ['medium' as QuizDifficulty, Validators.required],
    timeLimitMinutes: [''],
    passingPercent: [60, [Validators.required, Validators.min(1), Validators.max(100)]],
  });

  ngOnInit(): void {
    this.scope = this.route.snapshot.data['scope'] === 'publisher' ? 'publisher' : 'admin';
    this.base = this.scope === 'admin' ? '/admin/quizzes' : '/publisher/quizzes';
    const id = this.route.snapshot.paramMap.get('id');
    if (this.scope === 'publisher') {
      this.publishers.me().subscribe((session) => this.applyAccess(session.membership?.orgRole, session.organization?.status));
    }
    if (!id) {
      this.creating.set(true);
      this.loadBooks();
      this.loading.set(false);
      return;
    }
    this.loadQuiz(id);
  }

  questions(): StaffQuestion[] {
    return this.quiz()?.questions ?? [];
  }

  searchBooks(event: Event): void {
    const term = (event.target as HTMLInputElement).value.trim();
    if (this.scope !== 'admin') return;
    if (term.length === 1) return;
    this.bookService.adminList({ search: term.length >= 2 ? term : undefined, limit: 50 }).subscribe((result) => {
      this.books.set(result.items.map((book) => ({ id: book._id, title: book.title })));
    });
  }

  create(): void {
    if (!this.canWrite()) return;
    const settings = this.readSettings();
    if (!settings || !this.bookId()) {
      this.toast.error(this.bookId() ? 'Check the quiz settings.' : 'Choose a book.');
      return;
    }
    this.saving.set(true);
    this.quizzes.create(this.scope, this.bookId(), settings).subscribe({
      next: (quiz) => {
        this.saving.set(false);
        void this.router.navigate([this.base, quiz._id]);
      },
      error: () => this.saving.set(false),
    });
  }

  saveSettings(): void {
    if (!this.canWrite()) return;
    const current = this.quiz();
    const settings = this.readSettings();
    if (!current || !settings) {
      this.toast.error('Check the quiz settings.');
      return;
    }
    this.saving.set(true);
    this.quizzes.update(this.scope, current._id, settings).subscribe({
      next: (quiz) => {
        this.quiz.set(quiz);
        this.saving.set(false);
        this.toast.success('Quiz settings saved');
      },
      error: () => this.saving.set(false),
    });
  }

  publish(): void {
    const current = this.quiz();
    if (!current) return;
    this.quizzes.publish(this.scope, current._id).subscribe((quiz) => {
      this.quiz.set(quiz);
      this.toast.success('Quiz published');
    });
  }

  unpublish(): void {
    const current = this.quiz();
    if (!current || !confirm('Unpublish this quiz? Readers cannot start it, and open attempts can still be submitted.')) return;
    this.quizzes.unpublish(this.scope, current._id).subscribe((quiz) => {
      this.quiz.set(quiz);
      this.toast.success('Quiz unpublished');
    });
  }

  remove(): void {
    const current = this.quiz();
    if (!current || !confirm('Delete this draft quiz?')) return;
    this.quizzes.remove(this.scope, current._id).subscribe({
      next: () => {
        this.toast.success('Quiz deleted');
        void this.router.navigate([this.base]);
      },
    });
  }

  beginQuestion(): void {
    this.editingId.set(null);
    this.draft.set({ prompt: '', type: 'mcq', options: ['', ''], correctIndex: 0, explanation: '' });
  }

  editQuestion(question: StaffQuestion): void {
    const correctIndex = Math.max(0, question.options.findIndex((option) => option.id === question.correctOptionId));
    this.editingId.set(question._id);
    this.draft.set({
      prompt: question.prompt,
      type: question.type,
      options: question.type === 'true_false' ? ['True', 'False'] : question.options.map((option) => option.text),
      correctIndex,
      explanation: question.explanation,
    });
  }

  patchDraft(patch: Partial<QuestionDraft>): void {
    const current = this.draft();
    if (!current) return;
    this.draft.set({ ...current, ...patch });
  }

  setType(type: QuestionType): void {
    if (type === 'true_false') {
      this.patchDraft({ type, options: ['True', 'False'], correctIndex: 0 });
      return;
    }
    const current = this.draft();
    this.patchDraft({
      type,
      options: current && current.options.length >= 2 && current.type === 'mcq' ? current.options : ['', ''],
      correctIndex: 0,
    });
  }

  setOption(index: number, value: string): void {
    const current = this.draft();
    if (!current) return;
    const options = [...current.options];
    options[index] = value;
    this.draft.set({ ...current, options });
  }

  addOption(): void {
    const current = this.draft();
    if (!current || current.options.length >= 6) return;
    this.draft.set({ ...current, options: [...current.options, ''] });
  }

  removeOption(index: number): void {
    const current = this.draft();
    if (!current || current.options.length <= 2) return;
    const options = current.options.filter((_, optionIndex) => optionIndex !== index);
    const correctIndex = Math.min(current.correctIndex, options.length - 1);
    this.draft.set({ ...current, options, correctIndex });
  }

  saveQuestion(): void {
    const current = this.quiz();
    const draft = this.draft();
    if (!current || !draft) return;
    const prompt = draft.prompt.trim();
    if (!prompt) {
      this.toast.error('Add a question.');
      return;
    }
    if (draft.type === 'mcq') {
      const options = draft.options.map((option) => option.trim());
      if (options.length < 2 || options.length > 6) {
        this.toast.error('Multiple choice needs 2 to 6 choices.');
        return;
      }
      if (options.some((option) => !option)) {
        this.toast.error('Every choice needs text.');
        return;
      }
      if (new Set(options).size !== options.length) {
        this.toast.error('Choices on a question must be different.');
        return;
      }
    }
    const body = {
      prompt,
      type: draft.type,
      correctIndex: draft.correctIndex,
      explanation: draft.explanation.trim(),
      ...(draft.type === 'mcq' ? { options: draft.options.map((text) => ({ text: text.trim() })) } : {}),
    };
    this.saving.set(true);
    const request = this.editingId()
      ? this.quizzes.updateQuestion(this.scope, current._id, this.editingId()!, body)
      : this.quizzes.addQuestion(this.scope, current._id, body);
    request.subscribe({
      next: () => {
        this.saving.set(false);
        this.draft.set(null);
        this.editingId.set(null);
        this.loadQuiz(current._id);
      },
      error: () => this.saving.set(false),
    });
  }

  removeQuestion(question: StaffQuestion): void {
    const current = this.quiz();
    if (!current || !confirm('Delete this question?')) return;
    this.quizzes.removeQuestion(this.scope, current._id, question._id).subscribe(() => this.loadQuiz(current._id));
  }

  move(index: number, direction: -1 | 1): void {
    const current = this.quiz();
    const questions = [...this.questions()];
    const next = index + direction;
    if (!current || next < 0 || next >= questions.length) return;
    const [item] = questions.splice(index, 1);
    questions.splice(next, 0, item);
    this.quizzes.reorder(this.scope, current._id, questions.map((question) => question._id)).subscribe((ordered) => {
      this.quiz.update((quiz) => (quiz ? { ...quiz, questions: ordered, questionCount: ordered.length } : quiz));
    });
  }

  private loadQuiz(id: string): void {
    this.quizzes.staffGet(this.scope, id).subscribe({
      next: (quiz) => {
        this.quiz.set(quiz);
        this.settings.patchValue({
          title: quiz.title,
          difficulty: quiz.difficulty,
          timeLimitMinutes: quiz.timeLimitMinutes == null ? '' : String(quiz.timeLimitMinutes),
          passingPercent: quiz.passingPercent,
        });
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  private loadBooks(search?: string): void {
    if (this.scope === 'publisher') {
      this.publisherBooks.list().subscribe((books) => {
        this.books.set(books.map((book) => ({ id: book._id, title: book.title })));
      });
      return;
    }
    this.bookService.adminList({ search, limit: 50 }).subscribe((result) => {
      this.books.set(result.items.map((book) => ({ id: book._id, title: book.title })));
    });
  }

  private readSettings() {
    const raw = this.settings.getRawValue();
    const title = raw.title.trim();
    const passingPercent = Number(raw.passingPercent);
    const timeText = String(raw.timeLimitMinutes ?? '').trim();
    const timeLimitMinutes = timeText === '' ? null : Number(timeText);
    if (!title || !Number.isInteger(passingPercent) || passingPercent < 1 || passingPercent > 100) return null;
    if (timeLimitMinutes != null && (!Number.isInteger(timeLimitMinutes) || timeLimitMinutes < 1 || timeLimitMinutes > 180)) {
      return null;
    }
    return {
      title,
      difficulty: raw.difficulty,
      timeLimitMinutes,
      passingPercent,
    };
  }

  private applyAccess(role?: string, status?: string): void {
    const viewer = role === 'viewer';
    const suspended = status === 'suspended';
    this.canWrite.set(!viewer && !suspended);
    if (viewer) this.writeHint.set('Viewers can look at quizzes but cannot change them.');
    else if (suspended) this.writeHint.set('This house is suspended. Changes are paused.');
  }
}
