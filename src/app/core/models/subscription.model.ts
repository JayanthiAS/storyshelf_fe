import { SubscriptionStatus } from './enums.model';
import { SubscriptionPlan } from './subscription-plan.model';

export type SubscriptionAccessKind =
  | 'free'
  | 'lifetime'
  | 'renewing'
  | 'ending'
  | 'grace'
  | 'expired';

export interface SubscriptionAccess {
  kind: SubscriptionAccessKind;
  hasAccess: boolean;
  expiresAt: string | null;
  remainingMs: number | null;
  inGracePeriod: boolean;
  graceUntil: string | null;
  renewsAt: string | null;
  label: string;
}

export interface PopulatedUserRef {
  _id: string;
  email: string;
  firstName?: string;
  lastName?: string;
}

export interface Subscription {
  _id: string;
  userId: string | PopulatedUserRef;
  planId: string | SubscriptionPlan;
  status: SubscriptionStatus;
  stripeSubscriptionId?: string;
  currentPeriodStart: string;
  currentPeriodEnd?: string;
  cancelledAt?: string;
  cancelAtPeriodEnd?: boolean;
  graceUntil?: string | null;
}

export interface SubscriptionMeResponse {
  subscription: Subscription;
  plan: SubscriptionPlan;
  access?: SubscriptionAccess;
}

export interface CheckoutResponse {
  url: string;
  sessionId?: string;
}

export interface PortalResponse {
  url: string;
}
