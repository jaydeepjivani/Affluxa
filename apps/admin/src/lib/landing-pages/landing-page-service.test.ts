import { describe, expect, it } from 'vitest';
import {
  isAssignableLandingPage,
  roleHasPermission,
  validateDestinationUrl,
} from '@affluxa/shared';

describe('M02.3 landing page admin domain rules', () => {
  it('reuses campaigns.manage permission for landing page admin APIs', () => {
    expect(roleHasPermission('admin', 'campaigns.manage')).toBe(true);
    expect(roleHasPermission('affiliate', 'campaigns.manage')).toBe(false);
  });

  it('only allows validated assignable destinations', () => {
    expect(validateDestinationUrl('https://ok.example.com').ok).toBe(true);
    expect(validateDestinationUrl('https://10.0.0.5/x').ok).toBe(false);
    expect(
      isAssignableLandingPage({ status: 'approved', health_status: 'degraded' }),
    ).toBe(true);
  });
});
