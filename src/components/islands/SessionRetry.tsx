import { useRef, useState } from 'preact/hooks';
import { translator, type Locale } from '@/i18n';
import { account } from '@/i18n/ns/account';
import { common } from '@/i18n/ns/common';
import { $session, isUnavailable, loadSession } from '@/stores/session';
import { withLoader } from '@/stores/ui';

/**
 * The panel for a session Kart could not restore: the shopper is still signed
 * in, so the page that shows this neither redirects nor falls back to the guest
 * view. Shared by the account and the checkout so both say and behave the same.
 * `heading` is h2 where the page already has its own h1 (the checkout).
 */
export function SessionRetry({ locale, heading: Heading = 'h1' }: { locale: Locale; heading?: 'h1' | 'h2' }) {
  const t = translator(account, locale);
  const tc = translator(common, locale);
  const [retrying, setRetrying] = useState(false);
  /** The last retry ended in the same outage: say so, since the panel looks identical. */
  const [stillDown, setStillDown] = useState(false);
  const busy = useRef(false);

  async function retry(): Promise<void> {
    // aria-disabled keeps focus on the button but does not stop clicks, so the guard is here.
    if (busy.current) return;
    busy.current = true;
    setRetrying(true);
    setStillDown(false);
    // Another outage lands back in the store as the same panel; only a real failure is dropped here.
    await withLoader(t('retryingAccount'), () => loadSession(locale).catch(() => null));
    setStillDown(isUnavailable($session.get()));
    setRetrying(false);
    busy.current = false;
  }

  return (
    <div class="empty">
      <Heading class="hd text-[26px]">{t('unavailableTitle')}</Heading>
      <div role="status" aria-live="polite" class="flex flex-col items-center gap-1.5">
        <span class="mut">{t('unavailableBody')}</span>
        {stillDown && <span class="mut">{t('stillUnavailable')}</span>}
      </div>
      <button class="btn" type="button" aria-disabled={retrying} onClick={() => void retry()}>
        {tc('tryAgain')}
      </button>
    </div>
  );
}
