import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { CouponService, PromoCode } from '../../core/services/coupon.service';
import { SubscriptionService } from '../../core/services/subscription.service';
import { SubscriptionPlan } from '../../core/models/subscription-plan.model';
import { GuruCardComponent, SpinnerComponent } from '../../shared/layout/layout.components';
import { ToastService } from '../../shared/services/toast.service';

@Component({
  selector: 'app-admin-coupons',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, GuruCardComponent, SpinnerComponent],
  template: `
    <h2 class="mb-3">Coupons</h2>
    <p class="text-muted">Promotion codes apply to a new checkout. They do not change a subscription that is already active.</p>
    @if (loading()) { <app-spinner /> } @else {
      <div class="row g-3">
        <div class="col-lg-5">
          <app-guru-card title="New coupon">
            <form [formGroup]="form" (ngSubmit)="create()">
              <div class="mb-2"><label class="form-label">Code</label><input class="form-control" formControlName="code" placeholder="WELCOME10" /></div>
              <div class="mb-2">
                <label class="form-label">Discount</label>
                <select class="form-select" formControlName="kind">
                  <option value="percent">Percent off</option>
                  <option value="amount">Amount off</option>
                </select>
              </div>
              <div class="mb-2"><label class="form-label">Value</label><input class="form-control" type="number" formControlName="value" /></div>
              @if (form.controls.kind.value === 'amount') {
                <div class="mb-2"><label class="form-label">Currency</label><input class="form-control" formControlName="currency" /></div>
              }
              <div class="mb-2">
                <label class="form-label">Duration</label>
                <select class="form-select" formControlName="duration">
                  <option value="once">Once</option>
                  <option value="repeating">Repeating</option>
                  <option value="forever">Forever</option>
                </select>
              </div>
              @if (form.controls.duration.value === 'repeating') {
                <div class="mb-2"><label class="form-label">Months</label><input class="form-control" type="number" formControlName="durationInMonths" /></div>
              }
              <div class="mb-2"><label class="form-label">Max redemptions</label><input class="form-control" type="number" formControlName="maxRedemptions" placeholder="Unlimited if empty" /></div>
              <div class="mb-2"><label class="form-label">Expires</label><input class="form-control" type="date" formControlName="redeemBy" /></div>
              <div class="mb-3">
                <label class="form-label">Plans</label>
                <div class="form-text mb-1">Leave all unchecked to allow every active plan.</div>
                @for (plan of plans(); track plan._id) {
                  <div class="form-check">
                    <input class="form-check-input" type="checkbox" [id]="'plan-' + plan._id" [checked]="selectedPlans().includes(plan._id)" (change)="togglePlan(plan._id)" />
                    <label class="form-check-label" [for]="'plan-' + plan._id">{{ plan.name }} ({{ plan.currency }})</label>
                  </div>
                }
              </div>
              <button class="btn btn-primary" [disabled]="saving()">Create</button>
            </form>
          </app-guru-card>
        </div>
        <div class="col-lg-7">
          <app-guru-card title="Codes">
            <table class="table table-sm mb-0">
              <thead><tr><th>Code</th><th>Discount</th><th>Duration</th><th>Used</th><th>Expires</th><th>Active</th></tr></thead>
              <tbody>
                @for (coupon of coupons(); track coupon._id) {
                  <tr>
                    <td>{{ coupon.code }}</td>
                    <td>{{ discount(coupon) }}</td>
                    <td>{{ coupon.duration }}{{ coupon.durationInMonths ? ' · ' + coupon.durationInMonths + ' mo' : '' }}</td>
                    <td>{{ coupon.timesRedeemed }}{{ coupon.maxRedemptions ? ' / ' + coupon.maxRedemptions : '' }}</td>
                    <td>{{ coupon.redeemBy ? (coupon.redeemBy | date:'mediumDate') : '—' }}</td>
                    <td>
                      <button class="btn btn-sm btn-outline-secondary" type="button" (click)="toggle(coupon)">
                        {{ coupon.active ? 'Deactivate' : 'Reactivate' }}
                      </button>
                    </td>
                  </tr>
                } @empty { <tr><td colspan="6" class="text-muted">No coupons yet.</td></tr> }
              </tbody>
            </table>
          </app-guru-card>
        </div>
      </div>
    }
  `,
})
export class AdminCouponsComponent implements OnInit {
  private fb = inject(FormBuilder);
  private couponsApi = inject(CouponService);
  private subscriptions = inject(SubscriptionService);
  private toast = inject(ToastService);
  loading = signal(true);
  saving = signal(false);
  coupons = signal<PromoCode[]>([]);
  plans = signal<SubscriptionPlan[]>([]);
  selectedPlans = signal<string[]>([]);
  form = this.fb.group({
    code: ['', Validators.required],
    kind: ['percent'],
    value: [10, Validators.required],
    currency: ['usd'],
    duration: ['once'],
    durationInMonths: [1],
    maxRedemptions: [''],
    redeemBy: [''],
  });

  ngOnInit(): void {
    this.subscriptions.getPlans({ limit: 50 }).subscribe((result) => this.plans.set(result.items));
    this.load();
  }

  load(): void {
    this.couponsApi.list().subscribe({
      next: (coupons) => {
        this.coupons.set(coupons);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  togglePlan(id: string): void {
    this.selectedPlans.update((ids) => ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id]);
  }

  discount(coupon: PromoCode): string {
    if (coupon.percentOff != null) return `${coupon.percentOff}%`;
    return `${coupon.amountOff} ${coupon.currency ?? ''}`.trim();
  }

  create(): void {
    const raw = this.form.getRawValue();
    const body: Record<string, unknown> = {
      code: (raw.code ?? '').trim(),
      duration: raw.duration,
      planIds: this.selectedPlans(),
    };
    if (raw.kind === 'percent') body['percentOff'] = Number(raw.value);
    else {
      body['amountOff'] = Number(raw.value);
      body['currency'] = (raw.currency ?? 'usd').trim();
    }
    if (raw.duration === 'repeating') body['durationInMonths'] = Number(raw.durationInMonths);
    if (raw.maxRedemptions) body['maxRedemptions'] = Number(raw.maxRedemptions);
    if (raw.redeemBy) body['redeemBy'] = new Date(raw.redeemBy).toISOString();
    this.saving.set(true);
    this.couponsApi.create(body).subscribe({
      next: () => {
        this.toast.success('Coupon created');
        this.saving.set(false);
        this.load();
      },
      error: () => this.saving.set(false),
    });
  }

  toggle(coupon: PromoCode): void {
    this.couponsApi.setActive(coupon._id, !coupon.active).subscribe({
      next: () => this.load(),
    });
  }
}
