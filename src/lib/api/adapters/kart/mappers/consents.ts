import type { Consent, ConsentChange } from '../../../domain';
import type { KartConsents, KartConsentsChange } from '../types/consents';

export const toConsents = (wire: KartConsents): Consent[] =>
  wire.data.map((state) => ({ purpose: state.purpose, status: state.status, policyVersion: state.policy_version, recordedAt: state.recorded_at }));

export const toConsentsChange = (changes: ConsentChange[]): KartConsentsChange => ({
  consents: changes.map((change) => ({ purpose: change.purpose, status: change.status, policy_version: change.policyVersion })),
});
