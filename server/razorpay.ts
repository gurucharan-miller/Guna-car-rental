import crypto from 'node:crypto';
import type { PaymentGatewayConfig, RentPackage, SeaterFilter } from '../src/types/rental.ts';
import {
  calculatePaymentBreakdown,
  DEFAULT_RAZORPAY_FEE_PERCENT,
} from '../src/utils/rental.ts';

export interface PendingRazorpayOrder {
  orderId: string;
  referenceCode: string;
  docId: string;
  vehicleId: string;
  vehicleLabel: string;
  rentPackage: RentPackage;
  packageSummary: string;
  seater: SeaterFilter;
  pickupLocation: string;
  pickupDateTime: string;
  dropoffDateTime: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  notes: string;
  estimatedHours: number;
  includedKm: number;
  rentAmount: number;
  platformFeeAmount: number;
  totalPayable: number;
  createdAtMs: number;
}

const ORDER_TTL_MS = 45 * 60 * 1000; // 45 minutes
const pendingOrders = new Map<string, PendingRazorpayOrder>();

function pruneExpiredOrders(): void {
  const now = Date.now();
  for (const [key, order] of pendingOrders.entries()) {
    if (now - order.createdAtMs > ORDER_TTL_MS) {
      pendingOrders.delete(key);
    }
  }
}

export function getRazorpayCredentials(): {
  keyId: string;
  keySecret: string;
  feePercent: number;
} {
  const rawKeyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const rawKeySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  const rawFee = Number(process.env.RAZORPAY_FEE_PERCENT);

  const keyId =
    rawKeyId && !rawKeyId.includes('REPLACE_WITH') && /^rzp_(test|live)_/.test(rawKeyId)
      ? rawKeyId
      : '';
  const keySecret =
    rawKeySecret && !rawKeySecret.includes('REPLACE_WITH') ? rawKeySecret : '';
  const feePercent =
    Number.isFinite(rawFee) && rawFee >= 0 && rawFee <= 10
      ? rawFee
      : DEFAULT_RAZORPAY_FEE_PERCENT;

  return { keyId, keySecret, feePercent };
}

export function getRazorpayWebhookSecret(): string {
  const raw = (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
  return raw && !raw.includes('REPLACE_WITH') ? raw : '';
}

export function buildRazorpayBookingDocId(orderId: string): string {
  const safeOrder = orderId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 60);
  return `enq-rzp-${safeOrder || Date.now()}`;
}

export function getRazorpayPublicConfig(): PaymentGatewayConfig {
  const { keyId, keySecret, feePercent } = getRazorpayCredentials();
  if (!keyId || !keySecret) {
    return {
      configured: false,
      keyId: null,
      feePercent,
      mode: 'unconfigured',
    };
  }
  return {
    configured: true,
    keyId,
    feePercent,
    mode: keyId.startsWith('rzp_live_') ? 'live' : 'test',
  };
}

export function computeAuthoritativeFeeBreakdown(rentAmount: number) {
  const { feePercent } = getRazorpayCredentials();
  return calculatePaymentBreakdown(rentAmount, feePercent);
}

export async function createRazorpayGatewayOrder(params: {
  amountInRupees: number;
  receipt: string;
  notes: Record<string, string>;
}): Promise<{ id: string; amount: number; currency: string }> {
  const { keyId, keySecret } = getRazorpayCredentials();
  if (!keyId || !keySecret) {
    throw new Error('Razorpay credentials are not configured.');
  }

  const amountInPaise = Math.round(params.amountInRupees * 100);
  const authHeader = Buffer.from(`${keyId}:${keySecret}`, 'utf8').toString('base64');

  const response = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${authHeader}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: amountInPaise,
      currency: 'INR',
      receipt: params.receipt.slice(0, 40),
      payment_capture: 1,
      notes: params.notes,
    }),
  });

  if (!response.ok) {
    const errBody = (await response.json().catch(() => ({}))) as {
      error?: { description?: string };
    };
    throw new Error(
      errBody.error?.description || `Razorpay rejected order creation (${response.status}).`,
    );
  }

  const data = (await response.json()) as { id: string; amount: number; currency: string };
  return data;
}

export function savePendingOrder(order: PendingRazorpayOrder): void {
  pruneExpiredOrders();
  pendingOrders.set(order.orderId, order);
}

export function consumePendingOrder(orderId: string): PendingRazorpayOrder | null {
  pruneExpiredOrders();
  const found = pendingOrders.get(orderId) ?? null;
  if (found) {
    pendingOrders.delete(orderId);
  }
  return found;
}

export function peekPendingOrder(orderId: string): PendingRazorpayOrder | null {
  pruneExpiredOrders();
  return pendingOrders.get(orderId) ?? null;
}

export function verifyRazorpayPaymentSignature(
  orderId: string,
  paymentId: string,
  signature: string,
): boolean {
  const { keySecret } = getRazorpayCredentials();
  if (!keySecret || !orderId || !paymentId || !signature) return false;

  const expected = crypto
    .createHmac('sha256', keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(signature.trim(), 'utf8');
  if (expectedBuf.length !== providedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

export function verifyRazorpayWebhookSignature(
  rawBody: Buffer,
  signatureHeader: string,
): boolean {
  const webhookSecret = getRazorpayWebhookSecret();
  if (!webhookSecret || !Buffer.isBuffer(rawBody) || rawBody.length === 0 || !signatureHeader) {
    return false;
  }

  const expected = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBody)
    .digest('hex');

  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(signatureHeader.trim(), 'utf8');
  if (expectedBuf.length !== providedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

export async function fetchRazorpayPaymentDetails(paymentId: string): Promise<{
  id: string;
  status: string;
  amountRupees: number;
  method: string;
  orderId: string;
}> {
  const { keyId, keySecret } = getRazorpayCredentials();
  if (!keyId || !keySecret) {
    throw new Error('Razorpay credentials are not configured on the server.');
  }
  if (!/^pay_[A-Za-z0-9]{8,40}$/.test(paymentId)) {
    throw new Error('Invalid Razorpay Payment ID format.');
  }

  const authHeader = Buffer.from(`${keyId}:${keySecret}`, 'utf8').toString('base64');
  const response = await fetch(
    `https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`,
    {
      headers: { Authorization: `Basic ${authHeader}` },
    },
  );

  if (!response.ok) {
    throw new Error('Razorpay could not verify this payment ID.');
  }

  const data = (await response.json()) as {
    id: string;
    status: string;
    amount: number;
    method?: string;
    order_id?: string;
  };
  return {
    id: data.id,
    status: data.status,
    amountRupees: Math.round((Number(data.amount) || 0) / 100),
    method: data.method || 'online',
    orderId: data.order_id || '',
  };
}
