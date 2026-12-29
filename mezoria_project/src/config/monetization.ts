export type MezoriaPlanId = 'free' | 'creator' | 'growth' | 'business';

export type PlanEntitlements = {
  id: MezoriaPlanId;
  name: string;
  monthlyPriceMinorUnits: null;
  stores: number;
  productsPerStore: number;
  teamSeats: number;
  storageMb: number;
  customDomain: boolean;
  advancedAnalytics: boolean;
  automations: boolean;
  basicAssistant: boolean;
  monthlyVideoCredits: number;
  adSupported: boolean;
};

export const MEZORIA_PLANS: Record<MezoriaPlanId, PlanEntitlements> = {
  free: {
    id: 'free',
    name: 'Free',
    monthlyPriceMinorUnits: null,
    stores: 1,
    productsPerStore: 25,
    teamSeats: 1,
    storageMb: 100,
    customDomain: false,
    advancedAnalytics: false,
    automations: false,
    basicAssistant: true,
    monthlyVideoCredits: 0,
    adSupported: true,
  },
  creator: {
    id: 'creator',
    name: 'Creator',
    monthlyPriceMinorUnits: null,
    stores: 1,
    productsPerStore: 250,
    teamSeats: 2,
    storageMb: 2048,
    customDomain: true,
    advancedAnalytics: false,
    automations: false,
    basicAssistant: true,
    monthlyVideoCredits: 0,
    adSupported: false,
  },
  growth: {
    id: 'growth',
    name: 'Growth',
    monthlyPriceMinorUnits: null,
    stores: 5,
    productsPerStore: 2500,
    teamSeats: 5,
    storageMb: 20480,
    customDomain: true,
    advancedAnalytics: true,
    automations: true,
    basicAssistant: true,
    monthlyVideoCredits: 0,
    adSupported: false,
  },
  business: {
    id: 'business',
    name: 'Business',
    monthlyPriceMinorUnits: null,
    stores: 20,
    productsPerStore: 20000,
    teamSeats: 20,
    storageMb: 102400,
    customDomain: true,
    advancedAnalytics: true,
    automations: true,
    basicAssistant: true,
    monthlyVideoCredits: 0,
    adSupported: false,
  },
};


export type SellerSubscriptionOffer = {
  trialDays: number;
  introductoryDurationMonths: number;
  introductoryTotalMinorUnits: number;
  standardMonthlyMinorUnits: number;
  currency: 'USD';
  activationEvent: 'first_store_approval';
};

export const SELLER_SUBSCRIPTION_OFFER: SellerSubscriptionOffer = {
  trialDays: 4,
  introductoryDurationMonths: 2,
  introductoryTotalMinorUnits: 300,
  standardMonthlyMinorUnits: 2800,
  currency: 'USD',
  activationEvent: 'first_store_approval',
};

/** Display-only schedule. It does not start a trial, create an invoice or charge a seller. */
export function formatSellerSubscriptionOffer(): string[] {
  return [
    `${SELLER_SUBSCRIPTION_OFFER.trialDays} days free`,
    `$ ${(SELLER_SUBSCRIPTION_OFFER.introductoryTotalMinorUnits / 100).toFixed(2)} total for the next ${SELLER_SUBSCRIPTION_OFFER.introductoryDurationMonths} months`,
    `$ ${(SELLER_SUBSCRIPTION_OFFER.standardMonthlyMinorUnits / 100).toFixed(2)} per month after that`,
  ];
}

export type AdPlacement = 'editorial-inline' | 'public-marketplace-sponsored';

const AD_ALLOWED_PREFIXES = ['/blog', '/academy', '/themes', '/marketplace', '/resources'];
const AD_BLOCKED_PREFIXES = [
  '/login', '/register', '/forgot-password', '/checkout', '/payment',
  '/dashboard', '/admin', '/seller-dashboard', '/account', '/support',
  '/orders', '/downloads', '/affiliate-dashboard',
];

export function canShowMezoriaAd(input: {
  pathname: string;
  plan: MezoriaPlanId;
  consentGranted: boolean;
  placement: AdPlacement;
}): boolean {
  if (!input.consentGranted || !MEZORIA_PLANS[input.plan].adSupported) return false;
  const path = new URL(input.pathname, 'https://mezoria.invalid').pathname;
  if (AD_BLOCKED_PREFIXES.some((prefix) => path === prefix || path.startsWith(prefix + '/'))) return false;
  if (!AD_ALLOWED_PREFIXES.some((prefix) => path === prefix || path.startsWith(prefix + '/'))) return false;
  return input.placement === 'editorial-inline' || input.placement === 'public-marketplace-sponsored';
}
