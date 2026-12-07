import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { BookService } from '../../core/services/catalog.service';
import { CollectionService, BookCollection } from '../../core/services/collection.service';
import { Book } from '../../core/models/book.model';
import { BookCardComponent } from '../../shared/components/shared.components';
import { EmptyStateComponent, GuruCardComponent, SpinnerComponent } from '../../shared/layout/layout.components';
import { ToastService } from '../../shared/services/toast.service';

@Component({
  selector: 'app-collection-list',
  standalone: true,
  imports: [CommonModule, RouterLink, SpinnerComponent, EmptyStateComponent],
  template: `
    <h2 class="mb-4">Collections</h2>
    @if (loading()) { <app-spinner /> } @else if (!collections().length) {
      <app-empty-state message="No collections yet." />
    } @else {
      <div class="row g-3">
        @for (collection of collections(); track collection._id) {
          <div class="col-md-6">
            <a class="card text-decoration-none text-dark p-3 h-100" [routerLink]="['/collections', collection.slug]">
              <h5>{{ collection.title }}</h5>
              <p class="text-muted mb-0">{{ collection.description }}</p>
            </a>
          </div>
        }
      </div>
    }
  `,
})
export class CollectionListComponent implements OnInit {
  private collectionsApi = inject(CollectionService);
  loading = signal(true);
  collections = signal<BookCollection[]>([]);

  ngOnInit(): void {
    this.collectionsApi.listPublic().subscribe({
      next: (collections) => {
        this.collections.set(collections);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }
}

@Component({
  selector: 'app-collection-detail',
  standalone: true,
  imports: [CommonModule, RouterLink, BookCardComponent, SpinnerComponent, EmptyStateComponent],
  template: `
    @if (loading()) { <app-spinner /> } @else if (collection()) {
      <a routerLink="/collections" class="small">All collections</a>
      <h2 class="mt-2">{{ collection()!.title }}</h2>
      <p class="text-muted">{{ collection()!.description }}</p>
      @if (!collection()!.books?.length) {
        <app-empty-state message="This collection has no books on the shelf right now." />
      } @else {
        <div class="row g-3">
          @for (book of collection()!.books!; track book._id) {
            <div class="col-6 col-md-3"><app-book-card [book]="book" /></div>
          }
        </div>
      }
    }
  `,
})
export class CollectionDetailComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private collectionsApi = inject(CollectionService);
  loading = signal(true);
  collection = signal<BookCollection | null>(null);

  ngOnInit(): void {
    const slug = this.route.snapshot.paramMap.get('slug')!;
    this.collectionsApi.getPublic(slug).subscribe({
      next: (collection) => {
        this.collection.set(collection);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }
}

@Component({
  selector: 'app-admin-collections',
  standalone: true,
  imports: [CommonModule, RouterLink, GuruCardComponent, SpinnerComponent, EmptyStateComponent],
  template: `
    <div class="d-flex justify-content-between align-items-center mb-3">
      <h2 class="mb-0">Collections</h2>
      <a routerLink="/admin/collections/new" class="btn btn-primary">New collection</a>
    </div>
    @if (loading()) { <app-spinner /> } @else if (!collections().length) {
      <app-empty-state message="No collections yet." />
    } @else {
      <app-guru-card title="Curated shelves">
        <table class="table mb-0">
          <thead><tr><th>Title</th><th>Published</th><th></th></tr></thead>
          <tbody>
            @for (collection of collections(); track collection._id) {
              <tr>
                <td><a [routerLink]="['/admin/collections', collection._id]">{{ collection.title }}</a></td>
                <td>{{ collection.isPublished ? 'Yes' : 'Draft' }}</td>
                <td><button class="btn btn-sm btn-outline-danger" type="button" (click)="remove(collection)">Delete</button></td>
              </tr>
            }
          </tbody>
        </table>
      </app-guru-card>
    }
  `,
})
export class AdminCollectionsComponent implements OnInit {
  private collectionsApi = inject(CollectionService);
  private toast = inject(ToastService);
  loading = signal(true);
  collections = signal<BookCollection[]>([]);

  ngOnInit(): void { this.load(); }

  load(): void {
    this.collectionsApi.adminList({ limit: 50 }).subscribe({
      next: (result) => {
        this.collections.set(result.items);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  remove(collection: BookCollection): void {
    if (!confirm(`Delete ${collection.title}?`)) return;
    this.collectionsApi.remove(collection._id).subscribe({
      next: () => {
        this.toast.success('Collection deleted');
        this.load();
      },
    });
  }
}

@Component({
  selector: 'app-admin-collection-form',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, GuruCardComponent, SpinnerComponent],
  template: `
    <a routerLink="/admin/collections" class="small">Back to collections</a>
    <h2 class="mt-2">{{ isEdit ? 'Edit collection' : 'New collection' }}</h2>
    @if (loading()) { <app-spinner /> } @else {
      <app-guru-card title="Collection">
        <form [formGroup]="form" (ngSubmit)="save()">
          <div class="mb-3"><label class="form-label">Title</label><input class="form-control" formControlName="title" /></div>
          <div class="mb-3"><label class="form-label">Description</label><textarea class="form-control" rows="3" formControlName="description"></textarea></div>
          <div class="form-check mb-3">
            <input class="form-check-input" type="checkbox" id="published" formControlName="isPublished" />
            <label class="form-check-label" for="published">Published</label>
          </div>
          <div class="mb-3">
            <label class="form-label">Add a book</label>
            <div class="input-group">
              <input class="form-control" [value]="search()" (input)="search.set($any($event.target).value)" placeholder="Search title" />
              <button class="btn btn-outline-secondary" type="button" (click)="findBooks()">Search</button>
            </div>
            @for (book of results(); track book._id) {
              <button class="btn btn-sm btn-outline-primary me-2 mt-2" type="button" (click)="add(book)">{{ book.title }}</button>
            }
          </div>
          <ol class="list-group mb-3">
            @for (book of selected(); track book._id; let index = $index) {
              <li class="list-group-item d-flex justify-content-between align-items-center">
                <span>
                  {{ book.title }}
                  @if (hidden(book)) { <span class="badge bg-warning ms-2">Hidden on the public page</span> }
                </span>
                <span class="d-flex gap-1">
                  <button class="btn btn-sm btn-outline-secondary" type="button" (click)="move(index, -1)" [disabled]="index === 0">Up</button>
                  <button class="btn btn-sm btn-outline-secondary" type="button" (click)="move(index, 1)" [disabled]="index === selected().length - 1">Down</button>
                  <button class="btn btn-sm btn-outline-danger" type="button" (click)="remove(index)">Remove</button>
                </span>
              </li>
            } @empty { <li class="list-group-item text-muted">No books yet. A draft can be empty.</li> }
          </ol>
          <button class="btn btn-primary" [disabled]="saving()">Save</button>
        </form>
      </app-guru-card>
    }
  `,
})
export class AdminCollectionFormComponent implements OnInit {
  private fb = inject(FormBuilder);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private collectionsApi = inject(CollectionService);
  private booksApi = inject(BookService);
  private toast = inject(ToastService);
  isEdit = false;
  loading = signal(false);
  saving = signal(false);
  search = signal('');
  results = signal<Book[]>([]);
  selected = signal<Array<Book & { hiddenFromPublic?: boolean }>>([]);
  form = this.fb.group({
    title: ['', Validators.required],
    description: [''],
    isPublished: [false],
  });

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id || id === 'new') return;
    this.isEdit = true;
    this.loading.set(true);
    this.collectionsApi.adminGet(id).subscribe({
      next: (collection) => {
        this.form.patchValue({
          title: collection.title,
          description: collection.description,
          isPublished: !!collection.isPublished,
        });
        this.selected.set(collection.books ?? []);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  findBooks(): void {
    const search = this.search().trim();
    if (!search) return;
    this.booksApi.adminList({ search, limit: 8 }).subscribe((result) => this.results.set(result.items));
  }

  add(book: Book): void {
    if (this.selected().some((item) => item._id === book._id)) return;
    this.selected.update((books) => [...books, book]);
  }

  remove(index: number): void {
    this.selected.update((books) => books.filter((_, item) => item !== index));
  }

  move(index: number, delta: number): void {
    this.selected.update((books) => {
      const next = [...books];
      const target = index + delta;
      if (target < 0 || target >= next.length) return books;
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  }

  hidden(book: Book & { hiddenFromPublic?: boolean }): boolean {
    if (book.hiddenFromPublic) return true;
    if (book.status && book.status !== 'published') return true;
    if (book.releaseDate && new Date(book.releaseDate) > new Date()) return true;
    return false;
  }

  save(): void {
    if (this.form.invalid) return;
    this.saving.set(true);
    const raw = this.form.getRawValue();
    const body = {
      title: raw.title!.trim(),
      description: raw.description ?? '',
      isPublished: !!raw.isPublished,
      bookIds: this.selected().map((book) => book._id),
    };
    const id = this.route.snapshot.paramMap.get('id');
    const request = this.isEdit && id
      ? this.collectionsApi.update(id, body)
      : this.collectionsApi.create(body);
    request.subscribe({
      next: (collection) => {
        this.toast.success('Collection saved');
        this.router.navigate(['/admin/collections', collection._id]);
        this.saving.set(false);
        this.isEdit = true;
      },
      error: () => this.saving.set(false),
    });
  }
}
