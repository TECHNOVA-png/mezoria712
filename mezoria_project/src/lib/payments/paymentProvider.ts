/**
 * Provider-neutral payment contracts.
 *
 * Security boundary:
 * - This module is safe for browser use and contains no credentials.
 * - Provider API calls, signature checks and payment state transitions belong
 *   in trusted server-side functions only.
 * - A browser redirect is never proof that a payment succeeded.
 */
export type PaymentMethod =
  | 'card'
  | 'bank_transfer'
  | 'wallet'
  | 'raast'
  | 'payoneer_invoice'
  | 'manual';

export type PaymentProviderId =
  | 'safepay'
  | 'payfast'
  | 'bank_alfalah_alfa'
  | 'mcb_egate'
  | 'hbl_ipg'
  | 'nift_epay'
  | 'jazzcash'
  | 'easypaisa'
  | 'manual_bank'
  | 'payoneer';

export type PaymentEnvironment = 'sandbox' | 'production';
export type PaymentAvailability = 'planned' | 'sandbox_ready' | 'awaiting_merchant_approval' | 'active' | 'suspended';

export interface PaymentProviderPublicConfig {
  id: PaymentProviderId;
  displayName: string;
  availability: PaymentAvailability;
  methods: PaymentMethod[];
  currencies: string[];
  merchantCountries: string[];
  buyerCountries: string[];
  hostedCheckout: boolean;
  supportsRefunds: boolean;
  supportsRecurring: boolean;
  requiresMerchantApproval: boolean;
  note: string;
}

export interface CreatePaymentIntentInput {
  orderId: string;
  amountMinor: number;
  currency: string;
  returnUrl: string;
  cancelUrl: string;
  idempotencyKey: string;
}

export interface PaymentIntentResult {
  providerReference: string;
  checkoutUrl: string;
  expiresAt: string | null;
}

export interface VerifiedPaymentEvent {
  provider: PaymentProviderId;
  providerReference: string;
  merchantReference: string;
  eventId: string;
  amountMinor: number;
  currency: string;
  outcome: 'succeeded' | 'failed' | 'refunded' | 'disputed';
  occurredAt: string;
}

export interface PaymentProviderAdapter {
  readonly id: PaymentProviderId;
  createHostedCheckout(input: CreatePaymentIntentInput): Promise<PaymentIntentResult>;
  verifyWebhook(rawBody: string, signature: string | null, headers: Record<string, string>): Promise<VerifiedPaymentEvent>;
  requestRefund?(providerReference: string, amountMinor: number, idempotencyKey: string): Promise<{ providerRefundReference: string }>;
}

const publicProviders: PaymentProviderPublicConfig[] = [
  {
    id: 'safepay', displayName: 'Safepay', availability: 'awaiting_merchant_approval',
    methods: ['card', 'wallet', 'raast'], currencies: ['PKR'], merchantCountries: ['PK'],
    buyerCountries: ['PK', 'INTL'], hostedCheckout: true, supportsRefunds: true,
    supportsRecurring: false, requiresMerchantApproval: true,
    note: 'Preferred first integration candidate. Enable only after merchant approval and sandbox certification.'
  },
  {
    id: 'payfast', displayName: 'PayFast', availability: 'awaiting_merchant_approval',
    methods: ['card', 'wallet', 'raast', 'bank_transfer'], currencies: ['PKR'], merchantCountries: ['PK'],
    buyerCountries: ['PK', 'INTL'], hostedCheckout: true, supportsRefunds: true,
    supportsRecurring: false, requiresMerchantApproval: true,
    note: 'Secondary Pakistan gateway candidate; confirm card/wallet methods and international acceptance in merchant agreement.'
  },
  {
    id: 'bank_alfalah_alfa', displayName: 'Bank Alfalah Alfa Gateway', availability: 'planned',
    methods: ['card', 'wallet', 'bank_transfer'], currencies: ['PKR'], merchantCountries: ['PK'],
    buyerCountries: ['PK'], hostedCheckout: true, supportsRefunds: true,
    supportsRecurring: false, requiresMerchantApproval: true,
    note: 'Backup bank gateway; confirm available payment instruments and business eligibility.'
  },
  {
    id: 'nift_epay', displayName: 'NIFT ePay', availability: 'planned',
    methods: ['card', 'wallet', 'bank_transfer'], currencies: ['PKR'], merchantCountries: ['PK'],
    buyerCountries: ['PK'], hostedCheckout: true, supportsRefunds: true,
    supportsRecurring: false, requiresMerchantApproval: true,
    note: 'Additional local provider candidate; confirm merchant pricing, refund and settlement terms.'
  },
  {
    id: 'mcb_egate', displayName: 'MCB eGate', availability: 'planned',
    methods: ['card'], currencies: ['PKR'], merchantCountries: ['PK'],
    buyerCountries: ['PK', 'INTL'], hostedCheckout: true, supportsRefunds: true,
    supportsRecurring: false, requiresMerchantApproval: true,
    note: 'Requires registered Pakistan business and active MCB business account according to published FAQ.'
  },
  {
    id: 'hbl_ipg', displayName: 'HBL Internet Payment Gateway', availability: 'planned',
    methods: ['card'], currencies: ['PKR'], merchantCountries: ['PK'],
    buyerCountries: ['PK', 'INTL'], hostedCheckout: true, supportsRefunds: true,
    supportsRecurring: false, requiresMerchantApproval: true,
    note: 'Bank-specific merchant onboarding; confirm current account and age requirements directly with HBL.'
  },
  {
    id: 'jazzcash', displayName: 'JazzCash Business', availability: 'planned',
    methods: ['wallet', 'raast'], currencies: ['PKR'], merchantCountries: ['PK'],
    buyerCountries: ['PK'], hostedCheckout: false, supportsRefunds: false,
    supportsRecurring: false, requiresMerchantApproval: true,
    note: 'Manual merchant/QR flow until a merchant API contract and credentials are approved.'
  },
  {
    id: 'easypaisa', displayName: 'Easypaisa Merchant', availability: 'planned',
    methods: ['wallet'], currencies: ['PKR'], merchantCountries: ['PK'],
    buyerCountries: ['PK'], hostedCheckout: false, supportsRefunds: false,
    supportsRecurring: false, requiresMerchantApproval: true,
    note: 'Manual merchant flow until gateway access and merchant API credentials are approved.'
  },
  {
    id: 'payoneer', displayName: 'Payoneer', availability: 'planned',
    methods: ['payoneer_invoice'], currencies: ['USD', 'EUR', 'GBP'], merchantCountries: ['PK'],
    buyerCountries: ['INTL'], hostedCheckout: false, supportsRefunds: false,
    supportsRecurring: false, requiresMerchantApproval: true,
    note: 'For supported invoice/business-receipt use cases only; not assumed to be a general retail card gateway.'
  },
  {
    id: 'manual_bank', displayName: 'Manual bank transfer', availability: 'sandbox_ready',
    methods: ['manual', 'bank_transfer'], currencies: ['PKR'], merchantCountries: ['PK'],
    buyerCountries: ['PK'], hostedCheckout: false, supportsRefunds: false,
    supportsRecurring: false, requiresMerchantApproval: true,
    note: 'Manual reference/proof workflow. Payment stays pending until a trusted reviewer verifies it.'
  }
];

export function listPublicPaymentProviders(): PaymentProviderPublicConfig[] {
  return publicProviders.map((provider) => ({ ...provider, methods: [...provider.methods], currencies: [...provider.currencies], merchantCountries: [...provider.merchantCountries], buyerCountries: [...provider.buyerCountries] }));
}

export function getPublicPaymentProvider(id: PaymentProviderId): PaymentProviderPublicConfig | undefined {
  const provider = publicProviders.find((item) => item.id === id);
  return provider ? { ...provider, methods: [...provider.methods], currencies: [...provider.currencies], merchantCountries: [...provider.merchantCountries], buyerCountries: [...provider.buyerCountries] } : undefined;
}

/** Validate checkout input before it reaches a trusted server-side provider adapter. */
export function validatePaymentIntentInput(input: CreatePaymentIntentInput): string[] {
  const errors: string[] = [];
  if (!input.orderId.trim()) errors.push('An order reference is required.');
  if (!Number.isSafeInteger(input.amountMinor) || input.amountMinor <= 0) errors.push('Amount must be a positive integer in minor currency units.');
  if (!/^[A-Z]{3}$/.test(input.currency)) errors.push('Currency must be a three-letter ISO code.');
  if (!/^https:\/\//i.test(input.returnUrl) || !/^https:\/\//i.test(input.cancelUrl)) errors.push('Checkout return URLs must use HTTPS.');
  if (!input.idempotencyKey.trim() || input.idempotencyKey.length > 128) errors.push('A valid idempotency key is required.');
  return errors;
}
