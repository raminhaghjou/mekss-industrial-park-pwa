/** Developer credit shown at the foot of every page. */
const DEVELOPER = {
  name: 'رافیکس ای‌آی',
  latinName: 'RafixAI',
  website: 'https://rafixai.com',
  email: 'haghjouramin@gmail.com',
};

export const SiteCredit = ({ className = '' }) => (
  <p className={`flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 text-center text-xs text-foreground-500 ${className}`} data-testid="site-credit">
    <span>طراحی و توسعه توسط شرکت</span>
    <a
      href={DEVELOPER.website}
      target="_blank"
      rel="noopener noreferrer"
      className="font-bold text-[var(--color-brand)] underline-offset-4 hover:underline"
    >
      {DEVELOPER.name} ({DEVELOPER.latinName})
    </a>
    <span aria-hidden="true">·</span>
    <a href={`mailto:${DEVELOPER.email}`} className="underline-offset-4 hover:text-foreground hover:underline" dir="ltr">
      {DEVELOPER.email}
    </a>
  </p>
);

export default SiteCredit;
