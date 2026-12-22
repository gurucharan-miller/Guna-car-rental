export interface WhatsAppBookingAlertPayload {
  referenceCode: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  vehicleLabel: string;
  packageSummary?: string;
  includedKm: number;
  pickupLocation: string;
  pickupDateTime: string;
  dropoffDateTime: string;
  rentAmount: number;
  notes?: string;
  source?: 'web' | 'ai-bot';
}

const DEFAULT_ADMIN_WHATSAPP_NUMBER = '919597683160';
const WHATSAPP_GRAPH_API_VERSION = 'v21.0';
let warnedMissingWhatsAppConfig = false;

function formatInrAmount(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Math.max(0, Math.round(amount || 0)));
}

function formatReadableDateTime(value: string): string {
  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) return String(value || '').replace('T', ' ');
  return new Date(parsed).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function normalizeWhatsAppNumber(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

function getWhatsAppConfig() {
  const accessToken = (process.env.WHATSAPP_ACCESS_TOKEN || '').trim();
  const phoneNumberId = (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
  const adminNumber =
    normalizeWhatsAppNumber(process.env.ADMIN_WHATSAPP_NUMBER || '') ||
    DEFAULT_ADMIN_WHATSAPP_NUMBER;
  const customerTemplateName = (process.env.WHATSAPP_CUSTOMER_TEMPLATE_NAME || '').trim();
  const languageCode = (process.env.WHATSAPP_LANG_CODE || 'en_IN').trim() || 'en_IN';

  return {
    accessToken,
    phoneNumberId,
    adminNumber,
    customerTemplateName,
    languageCode,
    configured: Boolean(accessToken && phoneNumberId),
  };
}

export function isWhatsAppConfigured(): boolean {
  return getWhatsAppConfig().configured;
}

function buildAdminAlertText(booking: WhatsAppBookingAlertPayload): string {
  const lines = [
    `🚨 *NEW BOOKING ALERT — GUNA RENT A CAR*`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `*Ref:* ${booking.referenceCode}${booking.source === 'ai-bot' ? ' (AI Bot)' : ''}`,
    `*Customer:* ${booking.customerName}`,
    `*Phone:* ${booking.customerPhone}`,
    ...(booking.customerEmail ? [`*Email:* ${booking.customerEmail}`] : []),
    `*Vehicle:* ${booking.vehicleLabel}`,
    `*Package:* ${booking.packageSummary || 'Standard'} (${booking.includedKm} km incl.)`,
    `*Pickup:* ${formatReadableDateTime(booking.pickupDateTime)}`,
    `*Return:* ${formatReadableDateTime(booking.dropoffDateTime)}`,
    `*Hub:* ${booking.pickupLocation}`,
    `*Est. Rent:* ${formatInrAmount(booking.rentAmount)} (Pay at Pickup)`,
    ...(booking.notes ? [`*Notes:* ${booking.notes}`] : []),
  ];
  return lines.join('\n');
}

/**
 * Sends a non-blocking WhatsApp Cloud API booking alert to ADMIN_WHATSAPP_NUMBER.
 * If WhatsApp credentials are not configured yet, logs a gentle warning and never throws.
 */
export async function sendAdminBookingWhatsAppAlert(
  booking: WhatsAppBookingAlertPayload,
): Promise<{ sent: boolean; reason?: string }> {
  const cfg = getWhatsAppConfig();
  if (!cfg.configured) {
    if (!warnedMissingWhatsAppConfig) {
      warnedMissingWhatsAppConfig = true;
      console.warn(
        '[whatsapp] Meta WhatsApp Cloud API not configured (set WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID to enable automatic booking alerts). Bookings will continue normally.',
      );
    }
    return { sent: false, reason: 'not_configured' };
  }

  const endpoint = `https://graph.facebook.com/${WHATSAPP_GRAPH_API_VERSION}/${encodeURIComponent(cfg.phoneNumberId)}/messages`;

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: cfg.adminNumber,
        type: 'text',
        text: {
          preview_url: false,
          body: buildAdminAlertText(booking).slice(0, 4000),
        },
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      console.warn(
        `[whatsapp] Admin alert failed (HTTP ${res.status}, non-blocking):`,
        errBody.slice(0, 300),
      );
      return { sent: false, reason: `http_${res.status}` };
    }

    return { sent: true };
  } catch (err) {
    console.warn(
      '[whatsapp] Admin alert request failed (non-blocking):',
      err instanceof Error ? err.message : 'Unknown error',
    );
    return { sent: false, reason: 'network_error' };
  }
}

/**
 * Optional customer confirmation via pre-approved Meta WhatsApp template.
 * Runs only when WHATSAPP_CUSTOMER_TEMPLATE_NAME is explicitly configured.
 */
export async function sendCustomerBookingWhatsAppTemplate(
  booking: WhatsAppBookingAlertPayload,
): Promise<{ sent: boolean; reason?: string }> {
  const cfg = getWhatsAppConfig();
  if (!cfg.configured || !cfg.customerTemplateName) {
    return { sent: false, reason: 'not_configured' };
  }

  const customerTo = normalizeWhatsAppNumber(booking.customerPhone);
  if (customerTo.length < 11) {
    return { sent: false, reason: 'invalid_phone' };
  }

  const endpoint = `https://graph.facebook.com/${WHATSAPP_GRAPH_API_VERSION}/${encodeURIComponent(cfg.phoneNumberId)}/messages`;

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: customerTo,
        type: 'template',
        template: {
          name: cfg.customerTemplateName,
          language: { code: cfg.languageCode },
          components: [
            {
              type: 'body',
              parameters: [
                { type: 'text', text: booking.customerName.slice(0, 60) },
                { type: 'text', text: booking.referenceCode },
                { type: 'text', text: booking.vehicleLabel.slice(0, 60) },
                { type: 'text', text: formatReadableDateTime(booking.pickupDateTime) },
                { type: 'text', text: `${formatInrAmount(booking.rentAmount)} (Pay at Pickup)` },
              ],
            },
          ],
        },
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      console.warn(
        `[whatsapp] Customer template failed (HTTP ${res.status}, non-blocking):`,
        errBody.slice(0, 300),
      );
      return { sent: false, reason: `http_${res.status}` };
    }

    return { sent: true };
  } catch (err) {
    console.warn(
      '[whatsapp] Customer template request failed (non-blocking):',
      err instanceof Error ? err.message : 'Unknown error',
    );
    return { sent: false, reason: 'network_error' };
  }
}
