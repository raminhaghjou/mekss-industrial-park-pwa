import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, MapPin, Phone, Share2, X } from 'lucide-react';
import { publicAdvertisementImageUrl } from '../../utils/advertisementImages';
import { adAge, adPhones, adPlace, adPrice } from '../../utils/adDisplay';

/** Everything about one ad, with the way to reach whoever posted it. */
export const AdDetailDialog = ({ ad, onClose, onShare }) => {
  const [index, setIndex] = useState(0);
  const closeRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    const onKey = (event) => { if (event.key === 'Escape') onCloseRef.current(); };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
      /** @type {any} */ (previousFocus)?.focus?.();
    };
  }, []);

  const images = (ad.images || []).map(publicAdvertisementImageUrl).filter(Boolean);
  const phones = adPhones(ad);
  const price = adPrice(ad);
  const step = (delta) => setIndex((current) => (current + delta + images.length) % images.length);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center sm:p-4" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-labelledby="ad-detail-title" className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-[var(--color-surface)] text-[var(--color-ink)] sm:rounded-3xl">
        <div className="flex items-center justify-between gap-2 border-b border-[var(--color-border)] p-3">
          <button ref={closeRef} type="button" onClick={onClose} aria-label="بستن" className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-[var(--color-surface-soft)]">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
          <button type="button" onClick={() => onShare(ad)} className="flex h-10 items-center gap-2 rounded-full px-3 text-sm font-medium hover:bg-[var(--color-surface-soft)]">
            <Share2 className="h-4 w-4" aria-hidden="true" />
            اشتراک‌گذاری
          </button>
        </div>
        <div className="overflow-y-auto">
          {images.length > 0 && (
            <div className="relative bg-black">
              <img src={images[index]} alt={`${ad.title}، عکس ${(index + 1).toLocaleString('fa-IR')}`} className="max-h-[46dvh] w-full object-contain" />
              {images.length > 1 && (
                <>
                  <button type="button" onClick={() => step(-1)} aria-label="عکس قبلی" className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white"><ChevronRight className="h-5 w-5" aria-hidden="true" /></button>
                  <button type="button" onClick={() => step(1)} aria-label="عکس بعدی" className="absolute left-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white"><ChevronLeft className="h-5 w-5" aria-hidden="true" /></button>
                  <span className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-black/65 px-2.5 py-0.5 text-xs text-white">{(index + 1).toLocaleString('fa-IR')} از {images.length.toLocaleString('fa-IR')}</span>
                </>
              )}
            </div>
          )}
          <div className="space-y-4 p-5">
            <div>
              <h2 id="ad-detail-title" className="text-lg font-bold leading-8">{ad.title}</h2>
              <p className="mt-1 text-xs text-[var(--color-muted)]">{[adAge(ad.createdAt), ad.category?.label, ad.park?.name].filter(Boolean).join('، ')}</p>
              {price && <p className="mt-2 text-base font-bold text-[var(--color-brand-soft-fg)]">{price}</p>}
            </div>
            <p className="whitespace-pre-wrap text-sm leading-8">{ad.content}</p>
            <p className="flex items-start gap-2 text-sm text-[var(--color-muted)]">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{[adPlace(ad), ad.address].filter(Boolean).join('، ')}</span>
            </p>
          </div>
        </div>
        <div className="border-t border-[var(--color-border)] p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {phones.length ? (
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              {phones.map((phone) => (
                <a key={phone} href={`tel:${phone}`} className="flex h-11 shrink-0 items-center sm:flex-1 justify-center gap-2 rounded-[var(--radius-md)] bg-[var(--color-brand)] px-4 text-sm font-bold text-[var(--color-on-brand)]">
                  <Phone className="h-4 w-4" aria-hidden="true" />
                  <span dir="ltr">{phone}</span>
                </a>
              ))}
            </div>
          ) : (
            <p className="py-2 text-center text-sm text-[var(--color-muted)]">برای این آگهی شماره‌ی تماسی ثبت نشده است.</p>
          )}
        </div>
      </div>
    </div>
  );
};

export default AdDetailDialog;
