import { useLanguage } from '../i18n.jsx';

// Plain-language terms and privacy notice, in both languages via i18n.
export default function Terms() {
  const { t } = useLanguage();
  return (
    <section className="narrow prose">
      <p className="eyebrow">{t('termsEyebrow')}</p>
      <h1>{t('termsTitle')}</h1>
      {[1, 2, 3, 4, 5, 6].map((n) => (
        <div key={n}>
          <h2>{t(`terms${n}Title`)}</h2>
          <p>{t(`terms${n}Text`)}</p>
        </div>
      ))}
    </section>
  );
}
