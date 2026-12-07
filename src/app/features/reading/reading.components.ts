import { Component, computed, inject, NgZone, OnInit, OnDestroy, signal, ElementRef, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { BookService } from '../../core/services/catalog.service';
import { ReadingService } from '../../core/services/domain.service';
import { NoteService } from '../../core/services/note.service';
import { BookNote } from '../../core/models/notification.model';
import { ToastService } from '../../shared/services/toast.service';
import { GuruCardComponent, SpinnerComponent, EmptyStateComponent } from '../../shared/layout/layout.components';
import { BookCardComponent } from '../../shared/components/shared.components';
import { Book } from '../../core/models/book.model';
import { ReadingProgress } from '../../core/models/notification.model';
import { getEntityId, resolveUploadUrl } from '../../core/utils/helpers';
import { AuthService } from '../../core/auth/auth.service';
import { formatReadingTime } from './reader-insights.components';
import * as pdfjsLib from 'pdfjs-dist';

pdfjsLib.GlobalWorkerOptions.workerSrc = '/assets/pdfjs/pdf.worker.min.mjs';

function isPdfBytes(buffer: ArrayBuffer): boolean {
  const header = new TextDecoder().decode(buffer.slice(0, 5));
  return header.startsWith('%PDF');
}

interface EpubRendition {
  display: () => Promise<void>;
  on: (event: string, callback: (cfiRange: string, contents: { window: Window }) => void) => void;
  annotations: {
    highlight: (cfiRange: string, data: object, callback: () => void, className: string, styles: Record<string, string>) => void;
    remove: (cfiRange: string, type: string) => void;
  };
}

function textOffset(root: HTMLElement, node: Node, offset: number): number {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let count = 0;
  let current: Node | null;
  if (node.nodeType === Node.TEXT_NODE) {
    while ((current = walker.nextNode())) {
      if (current === node) return count + offset;
      count += current.textContent?.length ?? 0;
    }
    return -1;
  }
  const target = node.childNodes[offset] ?? null;
  while ((current = walker.nextNode())) {
    if (target && (current === target || target.contains(current))) return count;
    count += current.textContent?.length ?? 0;
  }
  return target ? -1 : count;
}

function wrapText(root: HTMLElement, start: number, length: number): void {
  if (length <= 0) return;
  const parts: { node: Text; start: number; end: number }[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let remaining = start;
  let left = length;
  let current: Node | null;
  while ((current = walker.nextNode()) && left > 0) {
    const text = current as Text;
    const size = text.textContent?.length ?? 0;
    if (remaining >= size) {
      remaining -= size;
      continue;
    }
    const take = Math.min(size - remaining, left);
    parts.push({ node: text, start: remaining, end: remaining + take });
    left -= take;
    remaining = 0;
  }
  for (const part of parts) {
    if (part.end < (part.node.textContent?.length ?? 0)) part.node.splitText(part.end);
    const mid = part.start > 0 ? part.node.splitText(part.start) : part.node;
    const mark = document.createElement('mark');
    mark.className = 'reader-highlight';
    mid.parentNode?.insertBefore(mark, mid);
    mark.appendChild(mid);
  }
}

@Component({
  selector: 'app-reading-list',
  standalone: true,
  imports: [CommonModule, RouterLink, BookCardComponent, SpinnerComponent, EmptyStateComponent, GuruCardComponent],
  template: `
    <div class="d-flex justify-content-between align-items-center mb-4">
      <h2 class="mb-0">Continue Reading</h2>
      <a routerLink="/reading/stats" class="btn btn-sm btn-outline-primary">Statistics</a>
    </div>
    @if (loading()) { <app-spinner /> } @else {
      @if (!inProgress().length) {
        <app-empty-state message="No books in progress" actionLabel="Browse Books" (action)="router.navigate(['/books'])" />
      } @else {
        <div class="row g-3">
          @for (p of inProgress(); track getBookId(p)) {
            <div class="col-md-4">
              <app-guru-card>
                <h6>{{ getBookTitle(p) }}</h6>
                <div class="progress mb-2"><div class="progress-bar" [style.width.%]="p.percentComplete"></div></div>
                <small class="text-muted">{{ p.totalPages > 0 ? 'Page ' + p.currentPage + ' / ' + p.totalPages : 'Not measured' }} · {{ minutes(p) }}</small>
                <a [routerLink]="['/books', getBookId(p), 'read']" class="btn btn-primary btn-sm mt-2">Continue</a>
              </app-guru-card>
            </div>
          }
        </div>
      }

      @if (completed().length) {
        <h2 class="mt-5 mb-4">Completed</h2>
        <div class="row g-3">
          @for (p of completed(); track getBookId(p)) {
            <div class="col-md-4">
              <app-guru-card>
                <h6>{{ getBookTitle(p) }}</h6>
                <div class="progress mb-2"><div class="progress-bar bg-success" style="width: 100%"></div></div>
                <small class="text-muted">
                  Finished{{ p.completedAt ? ' on ' + (p.completedAt | date:'mediumDate') : '' }}
                </small>
                <a [routerLink]="['/books', getBookId(p), 'read']" class="btn btn-outline-primary btn-sm mt-2">Read again</a>
              </app-guru-card>
            </div>
          }
        </div>
      }
    }
  `,
})
export class ReadingListComponent implements OnInit {
  private readingService = inject(ReadingService);
  router = inject(Router);
  loading = signal(true);
  progress = signal<ReadingProgress[]>([]);
  secondsByBook = signal<Record<string, number>>({});
  inProgress = computed(() => this.progress().filter((p) => !this.isCompleted(p)));
  completed = computed(() => this.progress().filter((p) => this.isCompleted(p)));

  ngOnInit(): void {
    this.readingService.getProgress().subscribe((r) => { this.progress.set(r); this.loading.set(false); });
    this.readingService.getStats().subscribe({
      next: (stats) => {
        const seconds: Record<string, number> = {};
        for (const book of stats.books) seconds[book.bookId] = book.seconds;
        this.secondsByBook.set(seconds);
      },
      error: () => {},
    });
  }

  minutes(progress: ReadingProgress): string {
    return formatReadingTime(this.secondsByBook()[this.getBookId(progress)] ?? 0);
  }

  private isCompleted(p: ReadingProgress): boolean {
    return !!p.isCompleted || (p.totalPages > 0 && p.currentPage >= p.totalPages);
  }

  getBookTitle(p: ReadingProgress): string {
    const b = p.bookId;
    return typeof b === 'object' ? b.title : 'Book';
  }

  getBookId(p: ReadingProgress): string {
    return getEntityId(p.bookId);
  }
}

@Component({
  selector: 'app-reading-history',
  standalone: true,
  imports: [CommonModule, BookCardComponent, SpinnerComponent, EmptyStateComponent],
  template: `
    <h2 class="mb-4">Reading History</h2>
    @if (loading()) { <app-spinner /> } @else if (!books().length) { <app-empty-state message="No reading history" /> }
    @else { <div class="row g-3">@for (b of books(); track b._id) { <div class="col-md-3"><app-book-card [book]="b" /></div> }</div> }
  `,
})
export class ReadingHistoryComponent implements OnInit {
  private readingService = inject(ReadingService);
  loading = signal(true);
  books = signal<Book[]>([]);
  ngOnInit(): void { this.readingService.getHistory().subscribe((r) => { this.books.set(r.items); this.loading.set(false); }); }
}

@Component({
  selector: 'app-book-reader',
  standalone: true,
  imports: [CommonModule, RouterLink, SpinnerComponent],
  template: `
    <div class="reader-fullscreen d-flex flex-column">
      <div class="d-flex justify-content-between align-items-center p-2 border-bottom bg-light">
        <button class="btn btn-sm btn-outline-secondary" (click)="close()">← Back</button>
        <span>{{ bookTitle() }}</span>
        <span class="d-flex align-items-center gap-2">
          <span class="text-muted small">Page {{ currentPage() }} / {{ totalPages() }}</span>
          <button class="btn btn-sm btn-outline-primary" type="button" (click)="notesOpen.set(!notesOpen())">Notes</button>
        </span>
      </div>
      <div class="d-flex flex-grow-1 overflow-hidden">
        <div class="flex-grow-1 d-flex flex-column overflow-hidden">
      @if (loading()) { <app-spinner /> }
      @else if (error()) {
        <div class="text-center p-5">
          <i class="icofont icofont-lock display-4 text-c-pink mb-3"></i>
          <h4>{{ error() }}</h4>
          <div class="d-flex gap-2 justify-content-center mt-3">
            @if (showUpgrade()) {
              <a routerLink="/pricing" class="btn btn-primary">Subscribe to Unlock</a>
            } @else if (showLogin()) {
              <a routerLink="/login" class="btn btn-primary">Sign In</a>
              <a routerLink="/register" class="btn btn-outline-secondary">Register</a>
            }
            <button class="btn btn-outline-secondary" (click)="close()">Back to Book</button>
          </div>
        </div>
      }
      @else if (isPdf) {
        <div class="flex-grow-1 overflow-auto p-3 text-center" #pdfContainer (mouseup)="capturePdfSelection()"></div>
        <div class="p-2 border-top d-flex justify-content-center gap-2">
          <button class="btn btn-sm btn-outline-primary" (click)="prevPage()" [disabled]="currentPage() <= 1">Prev</button>
          <button class="btn btn-sm btn-outline-primary" (click)="nextPage()" [disabled]="currentPage() >= totalPages()">Next</button>
        </div>
      }
      @else {
        <div class="flex-grow-1 overflow-auto p-4" #epubContainer></div>
      }
        </div>
        @if (notesOpen()) {
          <aside class="border-start bg-white p-3" style="width: 320px; overflow: auto">
            <h6>Personal notes</h6>
            <textarea class="form-control mb-2" rows="4" [value]="noteDraft()" (input)="noteDraft.set($any($event.target).value)" placeholder="Write a note"></textarea>
            @if (isPdf) {
              <div class="form-check mb-2">
                <input class="form-check-input" type="checkbox" id="note-page" [checked]="noteOnPage()" (change)="noteOnPage.set($any($event.target).checked)" />
                <label class="form-check-label" for="note-page">Attach to page {{ currentPage() }}</label>
              </div>
            }
            <button class="btn btn-sm btn-primary mb-3" type="button" (click)="saveNote()">{{ editingNoteId() ? 'Update note' : 'Save note' }}</button>
            @for (note of notes(); track note._id) {
              <div class="border rounded p-2 mb-2">
                <div class="small text-muted">{{ noteLabel(note) }}</div>
                @if (note.quote) {
                  <mark>{{ note.quote }}</mark>
                } @else {
                  <div>{{ note.body }}</div>
                  <button class="btn btn-link btn-sm p-0 me-2" type="button" (click)="editNote(note)">Edit</button>
                }
                <button class="btn btn-link btn-sm p-0 text-danger" type="button" (click)="deleteNote(note)">Delete</button>
              </div>
            }
          </aside>
        }
      </div>
      @if (highlightPrompt(); as prompt) {
        <button
          type="button"
          class="btn btn-sm btn-warning reader-highlight-save"
          [style.left.px]="prompt.x"
          [style.top.px]="prompt.y"
          (mousedown)="$event.preventDefault()"
          (click)="saveHighlight()"
        >Save highlight</button>
      }
    </div>
  `,
})
export class BookReaderComponent implements OnInit, OnDestroy {
  @ViewChild('pdfContainer') pdfContainer!: ElementRef<HTMLDivElement>;
  @ViewChild('epubContainer') epubContainer!: ElementRef<HTMLDivElement>;

  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private bookService = inject(BookService);
  private readingService = inject(ReadingService);
  private notesApi = inject(NoteService);
  private toast = inject(ToastService);
  private auth = inject(AuthService);
  private zone = inject(NgZone);
  notesOpen = signal(false);
  notes = signal<BookNote[]>([]);
  noteDraft = signal('');
  noteOnPage = signal(true);
  editingNoteId = signal<string | null>(null);
  highlightPrompt = signal<{ text: string; anchor: string; page: number | null; x: number; y: number } | null>(null);

  loading = signal(true);
  error = signal('');
  showUpgrade = signal(false);
  showLogin = signal(false);
  bookTitle = signal('');
  currentPage = signal(1);
  totalPages = signal(1);
  isPdf = true;
  private bookId = '';
  private fileMimeType = '';
  private fileUrl = '';
  private sessionStart = Date.now();
  private sessionId: string | null = null;
  private sessionReady?: Promise<string | null>;
  private sessionTimer?: ReturnType<typeof setInterval>;
  private pdfDoc: pdfjsLib.PDFDocumentProxy | null = null;
  private textLayerEl: HTMLElement | null = null;
  private epubRendition: EpubRendition | null = null;
  private saveTimer?: ReturnType<typeof setTimeout>;
  private readonly onPageHide = () => this.checkpointSession();

  ngOnInit(): void {
    const param = this.route.snapshot.paramMap.get('id')!;
    this.bookId = param;
    const requestedPage = Number(this.route.snapshot.queryParamMap.get('page'));
    if (requestedPage >= 1) this.currentPage.set(requestedPage);
    this.bookService.getById(param).subscribe({
      next: (b) => {
        this.bookId = b._id;
        this.bookTitle.set(b.title);
        this.fileMimeType = b.fileMimeType ?? '';
        this.fileUrl = b.fileUrl ?? '';
        this.isPdf = !this.fileMimeType.includes('epub');
        this.loadNotes();

        if (b.isLocked && !b.fileUrl) {
          this.blockLockedAccess();
          return;
        }
        if (!b.fileUrl) {
          this.error.set('Book file not yet uploaded.');
          this.loading.set(false);
          return;
        }

        this.readingService.getBookProgress(this.bookId).subscribe({
          next: (p) => {
            if (requestedPage >= 1 || p.isCompleted || !p.currentPage) return;
            this.currentPage.set(p.currentPage);
            if (this.pdfDoc && this.pdfContainer) this.renderPdfPage(this.clampPage(p.currentPage));
          },
          error: () => {},
        });
        this.loadContent();
      },
      error: () => {
        this.error.set('Unable to load book.');
        this.loading.set(false);
      },
    });
  }

  private blockLockedAccess(): void {
    if (!this.auth.isAuthenticated()) {
      this.error.set('Sign in and subscribe to read this premium book.');
      this.showLogin.set(true);
    } else {
      this.error.set('Subscribe to unlock and read this premium book.');
      this.showUpgrade.set(true);
    }
    this.loading.set(false);
  }

  ngOnDestroy(): void {
    clearInterval(this.sessionTimer);
    window.removeEventListener('pagehide', this.onPageHide);
    this.saveProgress();
    this.checkpointSession();
  }

  noteLabel(note: BookNote): string {
    if (note.quote) return note.pageNumber ? `Highlight · page ${note.pageNumber}` : 'Highlight';
    return note.pageNumber ? `Page ${note.pageNumber}` : 'Book note';
  }

  private beginSession(): void {
    if (!this.auth.isAuthenticated() || this.auth.isGuest() || this.sessionReady) return;
    this.sessionStart = Date.now();
    const startedAt = new Date(this.sessionStart).toISOString();
    this.sessionReady = new Promise((resolve) => {
      this.readingService.logSession({
        bookId: this.bookId,
        durationSeconds: 0,
        startedAt,
        endedAt: startedAt,
      }).subscribe({
        next: (session) => {
          this.sessionId = session._id;
          resolve(session._id);
        },
        error: () => resolve(null),
      });
    });
    this.sessionTimer = setInterval(() => this.checkpointSession(), 60_000);
    window.addEventListener('pagehide', this.onPageHide);
  }

  private checkpointSession(): void {
    if (!this.sessionReady || !this.bookId) return;
    const durationSeconds = Math.floor((Date.now() - this.sessionStart) / 1000);
    const endedAt = new Date().toISOString();
    void this.sessionReady.then((id) => {
      if (!id) return;
      this.readingService.updateSession(id, { durationSeconds, endedAt }).subscribe();
    });
  }

  private loadContent(): void {
    this.bookService.getContent(this.bookId).subscribe({
      next: async (blob) => {
        try {
          const bytes = await this.resolveContentBytes(blob);
          if (this.isPdf) {
            await this.renderPdf(bytes);
          } else {
            await this.renderEpub(bytes);
          }
          this.loading.set(false);
          this.beginSession();
        } catch (err) {
          this.error.set(err instanceof Error ? err.message : 'Unable to open this book.');
          this.loading.set(false);
        }
      },
      error: (e: HttpErrorResponse) => {
        const code = e.error?.code;
        if (code === 'BOOK_LOCKED') {
          this.error.set('Sign in and subscribe to read this premium book.');
          this.showLogin.set(true);
        } else if (code === 'SUBSCRIPTION_REQUIRED') {
          this.error.set('Subscribe to unlock and read this premium book.');
          this.showUpgrade.set(true);
        } else if (code === 'BOOK_NOT_RELEASED') {
          this.error.set('This book is not yet released.');
        } else if (code === 'BOOK_UNAVAILABLE') {
          this.error.set('This book is no longer available.');
        } else {
          this.error.set('Unable to load book content.');
        }
        this.loading.set(false);
      },
    });
  }

  /** Ensure we have raw PDF/EPUB bytes (handles legacy JSON-wrapped API responses). */
  private async resolveContentBytes(blob: Blob): Promise<ArrayBuffer> {
    let buffer = await blob.arrayBuffer();

    if (isPdfBytes(buffer) || this.fileMimeType.includes('epub')) {
      return buffer;
    }

    // Legacy: API wrapped binary in JSON envelope { success, data: ... }
    const text = new TextDecoder().decode(buffer.slice(0, 200));
    if (text.trimStart().startsWith('{')) {
      try {
        const json = JSON.parse(new TextDecoder().decode(buffer));
        if (json?.message) throw new Error(json.message);
      } catch {
        /* not JSON — fall through */
      }
    }

    // Fallback: fetch directly from static uploads path
    if (this.fileUrl) {
      const resp = await fetch(resolveUploadUrl(this.fileUrl));
      if (!resp.ok) throw new Error('Book file could not be loaded.');
      buffer = await resp.arrayBuffer();
      if (isPdfBytes(buffer) || this.fileMimeType.includes('epub')) {
        return buffer;
      }
    }

    throw new Error('Invalid PDF structure. The book file may be corrupt or was uploaded incorrectly.');
  }

  private async renderPdf(buffer: ArrayBuffer): Promise<void> {
    this.pdfDoc = await pdfjsLib.getDocument({ data: buffer.slice(0) }).promise;
    this.totalPages.set(this.pdfDoc.numPages);
    setTimeout(() => this.renderPdfPage(this.clampPage(this.currentPage())), 50);
  }

  private clampPage(page: number): number {
    return Math.min(Math.max(page, 1), this.pdfDoc?.numPages ?? 1);
  }

  private async renderPdfPage(pageNum: number): Promise<void> {
    if (!this.pdfDoc || !this.pdfContainer) return;
    const page = await this.pdfDoc.getPage(pageNum);
    const viewport = page.getViewport({ scale: 1.5 });
    const canvas = document.createElement('canvas');
    canvas.height = viewport.height;
    canvas.width = viewport.width;
    const stage = document.createElement('div');
    stage.style.position = 'relative';
    stage.style.display = 'inline-block';
    const textLayer = document.createElement('div');
    textLayer.className = 'reader-text-layer';
    stage.append(canvas, textLayer);
    this.pdfContainer.nativeElement.innerHTML = '';
    this.pdfContainer.nativeElement.appendChild(stage);
    this.textLayerEl = textLayer;
    this.highlightPrompt.set(null);
    await page.render({ canvasContext: canvas.getContext('2d')!, viewport }).promise;
    const layer = new pdfjsLib.TextLayer({
      textContentSource: page.streamTextContent(),
      container: textLayer,
      viewport,
    });
    await layer.render();
    this.currentPage.set(pageNum);
    this.paintPdfHighlights();
    this.scheduleSave();
  }

  capturePdfSelection(): void {
    const layer = this.textLayerEl;
    const selection = window.getSelection();
    if (!layer || !selection || selection.isCollapsed || selection.rangeCount === 0) {
      this.highlightPrompt.set(null);
      return;
    }
    const range = selection.getRangeAt(0);
    if (!layer.contains(range.startContainer) || !layer.contains(range.endContainer)) return;
    const text = selection.toString().replace(/\s+/g, ' ').trim();
    if (!text) {
      this.highlightPrompt.set(null);
      return;
    }
    if (text.length > 500) {
      this.toast.error('Select a shorter passage, up to 500 characters.');
      this.highlightPrompt.set(null);
      return;
    }
    const start = textOffset(layer, range.startContainer, range.startOffset);
    const end = textOffset(layer, range.endContainer, range.endOffset);
    if (start < 0 || end <= start) return;
    const rect = range.getBoundingClientRect();
    this.highlightPrompt.set({
      text,
      anchor: `${start}:${end - start}`,
      page: this.currentPage(),
      x: Math.max(8, rect.left),
      y: Math.min(window.innerHeight - 48, rect.bottom + 8),
    });
  }

  private async renderEpub(buffer: ArrayBuffer): Promise<void> {
    const ePub = (await import('epubjs')).default;
    const book = ePub(buffer);
    const rendition = book.renderTo(this.epubContainer.nativeElement, { width: '100%', height: '100%' }) as EpubRendition;
    this.epubRendition = rendition;
    rendition.on('selected', (cfiRange: string, contents: { window: Window }) => {
      const selection = contents.window.getSelection();
      const text = selection?.toString().replace(/\s+/g, ' ').trim() ?? '';
      if (!text || text.length > 500) {
        this.zone.run(() => {
          if (text.length > 500) this.toast.error('Select a shorter passage, up to 500 characters.');
          this.highlightPrompt.set(null);
        });
        return;
      }
      const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
      const rect = range?.getBoundingClientRect();
      const frame = contents.window.frameElement as HTMLElement | null;
      const frameRect = frame?.getBoundingClientRect();
      this.zone.run(() => {
        this.highlightPrompt.set({
          text,
          anchor: cfiRange,
          page: null,
          x: Math.max(8, (frameRect?.left ?? 0) + (rect?.left ?? 0)),
          y: Math.min(window.innerHeight - 48, (frameRect?.top ?? 0) + (rect?.bottom ?? 0) + 8),
        });
      });
    });
    await rendition.display();
    this.applyEpubHighlights();
  }

  prevPage(): void { if (this.currentPage() > 1) this.renderPdfPage(this.currentPage() - 1); }
  nextPage(): void { if (this.currentPage() < this.totalPages()) this.renderPdfPage(this.currentPage() + 1); }

  private scheduleSave(): void {
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.saveProgress(), 2000);
  }

  private saveProgress(): void {
    if (!this.bookId || this.error() || this.auth.isGuest()) return;
    if (this.isPdf) {
      if (!this.pdfDoc) return;
      this.readingService.saveProgress(this.bookId, {
        currentPage: this.currentPage(),
        totalPages: this.pdfDoc.numPages,
      }).subscribe();
      return;
    }
    this.readingService.saveProgress(this.bookId, { currentPage: 0, totalPages: 0 }).subscribe();
  }

  close(): void {
    this.router.navigate(['/books', this.bookId]);
  }

  private loadNotes(): void {
    if (!this.bookId) return;
    this.notesApi.forBook(this.bookId).subscribe({
      next: (notes) => {
        this.notes.set(notes);
        this.paintPdfHighlights();
        this.applyEpubHighlights();
      },
      error: () => this.notes.set([]),
    });
  }

  saveHighlight(): void {
    const prompt = this.highlightPrompt();
    if (!prompt || !this.bookId) return;
    if (!this.auth.isAuthenticated() || this.auth.isGuest()) {
      this.toast.error('Sign in to keep highlights.');
      return;
    }
    const duplicate = this.notes().some(
      (note) => note.quote === prompt.text && note.anchor === prompt.anchor && note.pageNumber === prompt.page,
    );
    if (duplicate) {
      this.toast.error('That highlight is already saved.');
      this.highlightPrompt.set(null);
      return;
    }
    this.notesApi.create({
      bookId: this.bookId,
      body: prompt.text,
      quote: prompt.text,
      anchor: prompt.anchor,
      ...(prompt.page ? { pageNumber: prompt.page } : {}),
    }).subscribe({
      next: (note) => {
        if (!note?._id) {
          this.toast.error('Sign in to keep highlights.');
          return;
        }
        this.highlightPrompt.set(null);
        window.getSelection()?.removeAllRanges();
        this.toast.success('Highlight saved');
        this.notesOpen.set(true);
        this.loadNotes();
      },
    });
  }

  private paintPdfHighlights(): void {
    const layer = this.textLayerEl;
    if (!layer || !this.isPdf) return;
    layer.querySelectorAll('mark.reader-highlight').forEach((mark) => {
      const parent = mark.parentNode;
      if (!parent) return;
      while (mark.firstChild) parent.insertBefore(mark.firstChild, mark);
      parent.removeChild(mark);
    });
    layer.normalize();
    const pageText = layerText(layer);
    for (const note of this.notes()) {
      if (!note.quote || note.pageNumber !== this.currentPage()) continue;
      const located = note.anchor?.match(/^(\d+):(\d+)$/);
      let start = located ? Number(located[1]) : pageText.indexOf(note.quote);
      let length = located ? Number(located[2]) : note.quote.length;
      if (start < 0 || start + length > pageText.length) {
        start = pageText.indexOf(note.quote);
        length = note.quote.length;
      }
      if (start < 0) continue;
      wrapText(layer, start, length);
    }
  }

  private applyEpubHighlights(): void {
    if (!this.epubRendition) return;
    for (const note of this.notes()) {
      if (!note.anchor || note.pageNumber) continue;
      try {
        this.epubRendition.annotations.highlight(
          note.anchor,
          {},
          () => undefined,
          'reader-highlight',
          { fill: 'rgba(255, 193, 7, 0.45)', 'fill-opacity': '0.45' },
        );
      } catch {
        /* A bad location should not block the rest of the highlights. */
      }
    }
  }

  saveNote(): void {
    const body = this.noteDraft().trim();
    if (!body || !this.bookId) {
      this.toast.error('Write a note before saving.');
      return;
    }
    const pageNumber = this.isPdf && this.noteOnPage() ? this.currentPage() : undefined;
    const editing = this.editingNoteId();
    const request = editing
      ? this.notesApi.update(editing, { body, ...(pageNumber ? { pageNumber } : {}) })
      : this.notesApi.create({ bookId: this.bookId, body, ...(pageNumber ? { pageNumber } : {}) });
    request.subscribe({
      next: () => {
        this.noteDraft.set('');
        this.editingNoteId.set(null);
        this.toast.success(editing ? 'Note updated' : 'Note saved');
        this.loadNotes();
      },
    });
  }

  editNote(note: BookNote): void {
    this.editingNoteId.set(note._id);
    this.noteDraft.set(note.body);
    this.noteOnPage.set(!!note.pageNumber);
  }

  deleteNote(note: BookNote): void {
    this.notesApi.remove(note._id).subscribe({
      next: () => {
        if (this.editingNoteId() === note._id) {
          this.editingNoteId.set(null);
          this.noteDraft.set('');
        }
        if (note.anchor && !note.pageNumber) {
          try { this.epubRendition?.annotations.remove(note.anchor, 'highlight'); } catch { /* already gone */ }
        }
        this.loadNotes();
      },
    });
  }
}

function layerText(root: HTMLElement): string {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let text = '';
  let current: Node | null;
  while ((current = walker.nextNode())) text += current.textContent ?? '';
  return text;
}
