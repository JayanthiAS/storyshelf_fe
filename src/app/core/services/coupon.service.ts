import { Injectable, inject } from '@angular/core';
import { ApiService } from '../http/api.service';
import { SubscriptionPlan } from '../models/subscription-plan.model';

export interface PromoCode {
  _id: string;
  code: string;
  percentOff: number | null;
  amountOff: number | null;
  currency: string | null;
  duration: 'once' | 'repeating' | 'forever';
  durationInMonths: number | null;
  maxRedemptions: number | null;
  redeemBy: string | null;
  planIds: string[] | SubscriptionPlan[];
  active: boolean;
  timesRedeemed: number;
}

@Injectable({ providedIn: 'root' })
export class CouponService {
  private readonly api = inject(ApiService);

  list() {
    return this.api.get<PromoCode[]>('/admin/coupons');
  }

  create(body: Record<string, unknown>) {
    return this.api.post<PromoCode>('/admin/coupons', body);
  }

  setActive(id: string, active: boolean) {
    return this.api.patch<PromoCode>(`/admin/coupons/${id}`, { active });
  }
}
