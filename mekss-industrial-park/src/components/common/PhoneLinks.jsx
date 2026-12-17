/**
 * A list of phone numbers, one per line, each a tap-to-call link. Numbers stay left-to-right
 * and in their saved order inside right-to-left text.
 * @param {{ phones: string[], className?: string }} props
 */
export const PhoneLinks = ({ phones, className = '' }) => {
  if (!phones?.length) return <span>—</span>;
  return (
    <span className={`flex flex-col items-start gap-0.5 ${className}`}>
      {phones.map((phone) => (
        <a key={phone} href={`tel:${phone}`} dir="ltr" className="tabular-nums hover:text-[var(--color-brand)]">
          {phone}
        </a>
      ))}
    </span>
  );
};

export default PhoneLinks;
