'use strict';
const crypto = require('node:crypto');

/**
 * ── PAYMENT PROVIDER CONTRACT ────────────────────────────────────────────────
 * Everything about money goes through this interface, so swapping the stub for
 * Paymob, Fawry, Stripe or Kashier never touches the course or enrolment code.
 *
 * To add a real provider:
 *   1. copy StubProvider below, rename it, and implement the four methods
 *   2. register it in `registry`
 *   3. set PAYMENT_PROVIDER=<your id> in .env
 * The methods are async on purpose: real providers make network calls.
 */
class PaymentProvider {
  /** Short id used in PAYMENT_PROVIDER, e.g. 'paymob'. */
  get id() { throw new Error('PaymentProvider.id is not implemented'); }

  /** Human label shown on the checkout page. */
  get label() { return this.id; }

  /**
   * Start a payment.
   * @returns {Promise<{reference: string, redirectUrl: string|null}>}
   *   redirectUrl: where to send the browser next (hosted checkout page, or a
   *   local confirmation page for the stub).
   */
  async createCheckout({ course, user, amountCents, currency, returnUrl }) { // eslint-disable-line no-unused-vars
    throw new Error('createCheckout is not implemented');
  }

  /**
   * Confirm a payment after the user comes back (or after a webhook).
   * @returns {Promise<{status: 'paid'|'failed'|'pending', amountCents: number, raw?: object}>}
   */
  async confirm({ reference }) { // eslint-disable-line no-unused-vars
    throw new Error('confirm is not implemented');
  }

  /** Refund all or part of a payment. */
  async refund({ reference, amountCents }) { // eslint-disable-line no-unused-vars
    throw new Error('refund is not implemented');
  }

  /** Verify a provider webhook. Return the event, or null if it is not genuine. */
  verifyWebhook({ headers, rawBody }) { // eslint-disable-line no-unused-vars
    return null;
  }
}

/**
 * STUB — clearly not real money.
 * It approves every checkout so the whole flow can be demonstrated, and it
 * records the provider name as `stub` on the enrolment so test sales are easy
 * to tell apart from real ones.
 */
class StubProvider extends PaymentProvider {
  get id() { return 'stub'; }
  get label() { return 'Test payments (no card charged)'; }

  async createCheckout({ course, amountCents, returnUrl }) {
    const reference = `stub_${crypto.randomBytes(12).toString('hex')}`;
    const url = `${returnUrl}${returnUrl.includes('?') ? '&' : '?'}ref=${encodeURIComponent(reference)}&amount=${amountCents}`;
    return { reference, redirectUrl: url };
  }

  async confirm({ reference }) {
    if (!String(reference).startsWith('stub_')) return { status: 'failed', amountCents: 0 };
    return { status: 'paid', amountCents: 0, raw: { provider: 'stub', reference } };
  }

  async refund() { return { status: 'refunded' }; }
}

const registry = {
  stub: StubProvider,
  // paymob: PaymobProvider,
  // fawry: FawryProvider,
  // stripe: StripeProvider,
};

function getProvider(id = process.env.PAYMENT_PROVIDER || 'stub') {
  const Provider = registry[id];
  if (!Provider) throw new Error(`Unknown payment provider "${id}". Registered: ${Object.keys(registry).join(', ')}`);
  return new Provider();
}

module.exports = { PaymentProvider, StubProvider, getProvider, registry };
