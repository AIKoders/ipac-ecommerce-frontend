import { useEffect, useState } from 'preact/hooks';
import { Icon } from '@/components/ui/Icon';
import { locales, localizePath, translator, type Locale } from '@/i18n';
import { account } from '@/i18n/ns/account';
import { common } from '@/i18n/ns/common';
import { apiPlan, getApi, type BillingProfile, type Customer } from '@/lib/api';
import { loadEmailOffers, saveEmailOffers, type EmailOffers } from './email-offers';

const LANGUAGE_NAME = { en: 'english', es: 'spanish' } as const;

/** Account details, read-only, and the shopper's preferences. `billing` is null until it loads; payment terms show only when the backend has some. */
export function Details({ locale, customer, billing }: { locale: Locale; customer: Customer; billing: BillingProfile | null }) {
  const t = translator(account, locale);
  const tc = translator(common, locale);
  const [offers, setOffers] = useState<EmailOffers | 'loading'>('loading');
  const [saving, setSaving] = useState(false);
  const [offersFailed, setOffersFailed] = useState(false);
  const api = getApi(locale);

  // Consent lives in the backend, so the row appears once it has been read in the browser.
  useEffect(() => {
    let current = true;
    void loadEmailOffers(api.account).then((state) => current && setOffers(state));
    return () => {
      current = false;
    };
  }, [customer.id]);

  async function chooseOffers(on: boolean) {
    if (saving || offers === 'loading' || offers === 'hidden' || offers === on) return;
    const previous = offers;
    setOffers(on);
    setOffersFailed(false);
    setSaving(true);
    const result = await saveEmailOffers(api.account, on);
    setSaving(false);
    if (result.ok) setOffers(result.on);
    else {
      setOffers(previous);
      setOffersFailed(true);
    }
  }

  return (
    <>
      <section class="pnl">
        <h2 class="hd">{t('details')}</h2>
        <div class="fgrid">
          <label class="fld">
            {tc('businessName')}
            <input type="text" value={customer.company ?? ''} readOnly />
          </label>
          <label class="fld">
            {tc('contact')}
            <input type="text" value={customer.firstName} readOnly />
          </label>
          <label class="fld">
            {tc('email')}
            <input type="email" value={customer.email} readOnly />
          </label>
          {billing?.terms && (
            <label class="fld">
              {t('paymentTerms')}
              <input type="text" value={billing.card ? t('termsValue', { days: billing.terms.netDays }) : t('termsValueNoCard', { days: billing.terms.netDays })} readOnly />
            </label>
          )}
        </div>
        {apiPlan.account === 'mock' && <span class="fine">{t('sampleNote')}</span>}
      </section>

      <section class="pnl">
        <h2 class="hd">{t('preferences')}</h2>
        <div class="sp flex-wrap">
          <div>
            <b>{tc('language')}</b>
            <br />
            <span class="fine">{t('languageNote')}</span>
          </div>
          {/* The language is the page's address, so choosing one is a link to this section in that language. */}
          <div class="seg" role="group" aria-label={tc('language')}>
            {locales.map((code) => (
              <a key={code} class={code === locale ? 'on' : undefined} href={`${localizePath(code, '/account')}?tab=details`} hreflang={code} lang={code} aria-current={code === locale ? 'true' : undefined}>
                {tc(LANGUAGE_NAME[code])}
              </a>
            ))}
          </div>
        </div>
        <Preference title={t('deliveryUpdates')} note={t('deliveryUpdatesNote')} on={t('on')} />
        <Preference title={tc('restockReminders')} note={t('restockRemindersNote')} on={t('on')} />
        {(offers === true || offers === false) && (
          <div class="sp flex-wrap">
            <div>
              <b>{t('emailOffers')}</b>
              <br />
              <span class="fine">{t('emailOffersNote')}</span>
              {offersFailed && (
                <p class="err" role="alert">
                  {tc('genericError')}
                </p>
              )}
            </div>
            <div class="seg" role="group" aria-label={t('emailOffers')} aria-busy={saving}>
              <button class={offers ? 'on' : undefined} type="button" aria-pressed={offers} aria-disabled={saving} onClick={() => void chooseOffers(true)}>
                {t('on')}
              </button>
              <button class={offers ? undefined : 'on'} type="button" aria-pressed={!offers} aria-disabled={saving} onClick={() => void chooseOffers(false)}>
                {t('off')}
              </button>
            </div>
          </div>
        )}
      </section>
    </>
  );
}

/** A notification the account has switched on. There is nothing to change yet, so it is shown as a state. */
function Preference({ title, note, on }: { title: string; note: string; on: string }) {
  return (
    <div class="sp flex-wrap">
      <div>
        <b>{title}</b>
        <br />
        <span class="fine">{note}</span>
      </div>
      <span class="pillx g">
        <Icon name="check" />
        {on}
      </span>
    </div>
  );
}
