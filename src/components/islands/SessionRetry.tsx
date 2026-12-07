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
 */
export function SessionRetry({ locale }: { locale: Locale }) {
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
      <h1 class="hd text-[26px]">{t('unavailableTitle')}</h1>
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
