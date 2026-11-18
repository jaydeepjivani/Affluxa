import { describe, expect, it } from 'vitest';
import {
  findUnknownWhatsAppMacros,
  renderWhatsAppMacros,
  validateWhatsAppMacroTemplate,
} from './whatsapp-macros';

describe('whatsapp macros', () => {
  it('rejects unknown macros fail-closed', () => {
    expect(findUnknownWhatsAppMacros('Hi {customer_name}')).toEqual([
      'customer_name',
    ]);
    expect(validateWhatsAppMacroTemplate('Sold {payout} {currency}').ok).toBe(
      true,
    );
    expect(validateWhatsAppMacroTemplate('Hi {email}').ok).toBe(false);
  });

  it('renders approved macros without control characters', () => {
    const result = renderWhatsAppMacros(
      'Lead {external_lead_id} sold for {payout} {currency}',
      {
        external_lead_id: 'abc\n123',
        payout: 12.5,
        currency: 'USD',
      },
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value).toBe('Lead abc123 sold for 12.5 USD');
    }
  });
});
