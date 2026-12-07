/**
 * The email-offers row's behaviour apart from the markup: reading the
 * `email_marketing` consent and writing it back. Kept pure so the failure
 * rules (hide on any load error, revert on a failed write) are tested.
 */
import { POLICY_VERSION } from '@/config/legal';
import type { getApi } from '@/lib/api';

type Account = Pick<ReturnType<typeof getApi>['account'], 'getConsents' | 'updateConsents'>;

/** `hidden` covers a store that does not collect consent (409 `feature_disabled`) and any failed read: better no row than a false state. */
export type EmailOffers = boolean | 'hidden';

const isOn = (consents: { purpose: string; status: string | null }[]): boolean => consents.find((consent) => consent.purpose === 'email_marketing')?.status === 'granted';

export async function loadEmailOffers(account: Account): Promise<EmailOffers> {
  try {
    return isOn(await account.getConsents());
  } catch {
    return 'hidden';
  }
}

/** On success `on` is what the backend stored, not what was asked; on failure the caller puts the toggle back. */
export async function saveEmailOffers(account: Account, on: boolean): Promise<{ ok: true; on: boolean } | { ok: false }> {
  try {
    return { ok: true, on: isOn(await account.updateConsents([{ purpose: 'email_marketing', status: on ? 'granted' : 'withdrawn', policyVersion: POLICY_VERSION }])) };
  } catch {
    return { ok: false };
  }
}
