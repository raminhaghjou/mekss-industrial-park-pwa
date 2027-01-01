import { Link } from 'react-router-dom';
import { Heart, Image as ImageIcon, MapPin, Sparkles } from 'lucide-react';
import { publicAdvertisementImageUrl } from '../../utils/advertisementImages';
import { adPlace, adPrice, adAge } from '../../utils/adDisplay';

/** One ad on the wall. The title is a real link whose hit area covers the whole card. */
export const AdCard = ({ ad, to, favorited = false, onToggleFavorite, className = '' }) => {
  const image = publicAdvertisementImageUrl(ad.images?.[0]);
  const price = adPrice(ad);
  const count = ad.images?.length || 0;
  return (
    <article className={`group relative flex flex-col overflow-hidden rounded-[var(--radius-lg)] border bg-[var(--color-surface)] shadow-[var(--shadow-card)] transition-shadow hover:shadow-[var(--shadow-elevated)] focus-within:ring-2 focus-within:ring-[var(--color-brand)] ${ad.isFeatured ? 'border-[var(--color-brand)]' : 'border-[var(--color-border)]'} ${className}`}>
      <div className="relative aspect-[4/3] overflow-hidden bg-[var(--color-brand-soft)]">
        {image ? (
          <img src={image} alt={ad.title} loading="lazy" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transform-none" />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-[var(--color-brand-soft-fg)]">
            <ImageIcon className="h-7 w-7" aria-hidden="true" />
            <span className="text-xs">بدون تصویر</span>
          </div>
        )}
        {ad.isFeatured && (
          <span className="absolute right-2 top-2 flex items-center gap-1 rounded-full bg-[var(--color-brand)] px-2.5 py-1 text-[11px] font-bold text-[var(--color-on-brand)]">
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            ویژه
          </span>
        )}
        {count > 1 && (
          <span className="absolute bottom-2 left-2 rounded-full bg-black/65 px-2 py-0.5 text-[11px] text-white">{count.toLocaleString('fa-IR')} عکس</span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-3">
        <h3 className="line-clamp-2 min-h-[3rem] text-sm font-bold leading-6 text-[var(--color-ink)]">
          <Link to={to} className="outline-none after:absolute after:inset-0">{ad.title}</Link>
        </h3>
        <p className="truncate text-sm font-semibold text-[var(--color-brand-soft-fg)]">{price || ad.category?.label || 'آگهی'}</p>
        <div className="mt-auto flex items-center justify-between gap-2 text-xs text-[var(--color-muted)]">
          <span className="flex min-w-0 items-center gap-1">
            <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{adPlace(ad)}</span>
          </span>
          <span className="shrink-0">{adAge(ad.createdAt)}</span>
        </div>
      </div>
      {onToggleFavorite && (
        <button
          type="button"
          onClick={() => onToggleFavorite(ad, favorited)}
          aria-pressed={favorited}
          aria-label={favorited ? 'حذف از علاقه‌مندی' : 'افزودن به علاقه‌مندی'}
          className="absolute left-2 top-2 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-[var(--color-surface)] text-[var(--color-ink)] shadow-[var(--shadow-card)]"
        >
          <Heart className={`h-4 w-4 ${favorited ? 'fill-danger-500 text-danger-500' : ''}`} aria-hidden="true" />
        </button>
      )}
    </article>
  );
};

export default AdCard;
