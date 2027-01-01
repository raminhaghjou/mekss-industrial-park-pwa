import { useDeferredValue, useMemo } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Heart, Megaphone, Plus, Search, X } from 'lucide-react';
import { Alert, AlertContent, AlertDescription, AlertTitle, Skeleton } from '@heroui/react';
import { PublicShell } from '../../components/public/PublicShell';
import { AdCard } from '../../components/advertisements/AdCard';
import { AdDetailDialog } from '../../components/advertisements/AdDetailDialog';
import { advertisementApi } from '../../services/api/advertisement.api';
import { publicApi } from '../../services/api/public.api';
import { useAuth } from '../../providers/AuthProvider';
import { useNotification } from '../../providers/NotificationProvider';
import { useSeo } from '../../hooks/useSeo';
import { getErrorMessage } from '../../utils/apiError';
import { EmptyState } from '../../components/common/EmptyState';

const POSTER_ROLES = ['SUPER_ADMIN', 'PARK_MANAGER', 'FACTORY_OWNER'];
const SORTS = [
  { id: 'new', label: 'تازه‌ترین' },
  { id: 'featured', label: 'ویژه‌ها اول' },
  { id: 'cheap', label: 'ارزان‌ترین' },
  { id: 'costly', label: 'گران‌ترین' },
];

const priceOr = (ad, fallback) => (Number(ad.price) > 0 ? Number(ad.price) : fallback);
const sortAds = (ads, sort) => {
  if (sort === 'featured') return [...ads].sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured));
  if (sort === 'cheap') return [...ads].sort((a, b) => priceOr(a, Infinity) - priceOr(b, Infinity));
  if (sort === 'costly') return [...ads].sort((a, b) => priceOr(b, -1) - priceOr(a, -1));
  return ads;
};

const chip = (active) => `shrink-0 rounded-full border px-4 py-2 text-sm font-medium transition ${active
  ? 'border-[var(--color-brand)] bg-[var(--color-brand)] text-[var(--color-on-brand)]'
  : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-ink)] hover:border-[var(--color-brand)]'}`;
const field = 'h-11 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm text-[var(--color-ink)]';

export const AdsWallPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { showNotification } = useNotification();
  const queryClient = useQueryClient();
  // Filters and the open ad live in the address, so a result or an ad can be shared and revisited.
  const [params, setParams] = useSearchParams();
  const q = params.get('q') || '';
  const category = params.get('category') || '';
  const province = params.get('province') || '';
  const sort = params.get('sort') || 'new';
  const savedOnly = Boolean(user) && params.get('saved') === '1';
  const openId = params.get('ad');
  const deferredQ = useDeferredValue(q);

  const setParam = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    setParams(next, { replace: true });
  };
  const linkTo = (ad) => {
    const next = new URLSearchParams(params);
    next.set('ad', ad.id);
    return `/ads?${next.toString()}`;
  };
  const closeDetail = () => setParam('ad', '');

  const { data: categories = [] } = useQuery({
    queryKey: ['advertisement-categories'],
    queryFn: () => advertisementApi.getCategories().then((res) => res.data),
  });
  const { data: ads = [], isLoading, isError, error } = useQuery({
    queryKey: ['advertisements', 'public-wall', category, deferredQ],
    queryFn: () => advertisementApi.getPublicAdvertisements({
      category: category || undefined,
      search: deferredQ.trim() || undefined,
    }).then((res) => res.data),
  });
  const { data: featured = [] } = useQuery({
    queryKey: ['advertisements', 'featured-public'],
    queryFn: () => publicApi.getFeaturedAdvertisements().then((res) => res.data),
  });
  const { data: favorites = [] } = useQuery({
    queryKey: ['advertisements', 'favorites'],
    queryFn: () => advertisementApi.getFavorites().then((res) => res.data),
    enabled: Boolean(user),
  });
  const favoriteIds = useMemo(() => new Set((favorites || []).map((item) => item.id)), [favorites]);

  const toggleFavorite = useMutation({
    mutationFn: (/** @type {{ id: string, favorited: boolean }} */ { id, favorited }) => (
      favorited ? advertisementApi.removeFavorite(id) : advertisementApi.addFavorite(id)
    ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['advertisements', 'favorites'] }),
    onError: (err) => showNotification(getErrorMessage(err, 'به‌روزرسانی علاقه‌مندی ناموفق بود'), 'error'),
  });
  const onToggleFavorite = user ? (ad, favorited) => toggleFavorite.mutate({ id: ad.id, favorited }) : undefined;

  const provinces = useMemo(
    () => [...new Set([...ads.map((ad) => ad.province), province].filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fa')),
    [ads, province],
  );
  const shown = useMemo(
    () => sortAds(ads.filter((ad) => (!province || ad.province === province) && (!savedOnly || favoriteIds.has(ad.id))), sort),
    [ads, province, savedOnly, favoriteIds, sort],
  );
  const filtered = Boolean(q || category || province || savedOnly);
  const opened = openId ? ads.find((ad) => ad.id === openId) || featured.find((ad) => ad.id === openId) : null;

  useSeo(opened ? { title: opened.title, description: opened.content, path: `/ads?ad=${opened.id}` } : null);

  const share = async (ad) => {
    const url = `${window.location.origin}/ads?ad=${ad.id}`;
    try {
      if (navigator.share) await navigator.share({ title: ad.title, url });
      else {
        await navigator.clipboard.writeText(url);
        showNotification('نشانی آگهی کپی شد', 'success');
      }
    } catch (err) {
      if (err?.name !== 'AbortError') showNotification('اشتراک‌گذاری ممکن نشد', 'error');
    }
  };

  const post = () => navigate(user ? '/advertisements/new' : '/login');
  const canPost = !user || POSTER_ROLES.includes(user.role);
  const card = (ad, className) => (
    <AdCard key={ad.id} ad={ad} to={linkTo(ad)} favorited={favoriteIds.has(ad.id)} onToggleFavorite={onToggleFavorite} className={className} />
  );

  return (
    <PublicShell>
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[var(--color-ink)] sm:text-[2rem]">دیوار آگهی</h1>
            <p className="mt-2 text-sm leading-7 text-[var(--color-muted)]">آگهی‌های تأییدشده‌ی واحدهای صنعتی: خرید و فروش، خدمات، استخدام و اجاره.</p>
          </div>
          <div className="flex gap-2">
            {user && canPost && (
              <Link to="/advertisements" className={`${field} inline-flex items-center font-medium`}>آگهی‌های من</Link>
            )}
            {canPost && (
              <button type="button" onClick={post} className="inline-flex h-11 items-center gap-2 rounded-[var(--radius-md)] bg-[var(--color-brand)] px-4 text-sm font-bold text-[var(--color-on-brand)]">
                <Plus className="h-4 w-4" aria-hidden="true" />
                ثبت آگهی
              </button>
            )}
          </div>
        </div>

        <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1fr)_12rem_11rem]">
          <label className="relative col-span-2 block sm:col-span-1">
            <span className="sr-only">جستجو در آگهی‌ها</span>
            <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-muted)]" aria-hidden="true" />
            <input type="search" value={q} onChange={(event) => setParam('q', event.target.value)} placeholder="جستجو در عنوان، متن یا شهر" className={`${field} w-full pr-10`} />
          </label>
          <select value={province} onChange={(event) => setParam('province', event.target.value)} aria-label="استان" className={field}>
            <option value="">همه‌ی استان‌ها</option>
            {provinces.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
          <select value={sort} onChange={(event) => setParam('sort', event.target.value === 'new' ? '' : event.target.value)} aria-label="ترتیب نمایش" className={field}>
            {SORTS.filter((item) => !['cheap', 'costly'].includes(item.id) || item.id === sort || ads.some((ad) => Number(ad.price) > 0)).map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </div>

        <div className="-mx-4 mb-5 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label="دسته‌بندی">
          <button type="button" aria-pressed={!category} onClick={() => setParam('category', '')} className={chip(!category)}>همه</button>
          {categories.map((item) => (
            <button key={item.id} type="button" aria-pressed={category === item.key} onClick={() => setParam('category', category === item.key ? '' : item.key)} className={chip(category === item.key)}>
              {item.label}
            </button>
          ))}
          {user && (
            <button type="button" aria-pressed={savedOnly} onClick={() => setParam('saved', savedOnly ? '' : '1')} className={`${chip(savedOnly)} flex items-center gap-1.5`}>
              <Heart className="h-3.5 w-3.5" aria-hidden="true" />
              نشان‌شده‌ها
            </button>
          )}
        </div>

        {!filtered && featured.length > 0 && (
          <section className="mb-8" aria-labelledby="featured-title">
            <h2 id="featured-title" className="mb-3 text-base font-bold text-[var(--color-ink)]">آگهی‌های ویژه</h2>
            <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-3 sm:mx-0 sm:px-0">
              {featured.map((ad) => card(ad, 'w-64 shrink-0 snap-start'))}
            </div>
          </section>
        )}

        {!isLoading && !isError && (
          <div className="mb-3 flex items-center justify-between gap-3">
            <p className="text-sm text-[var(--color-muted)]" aria-live="polite">{shown.length.toLocaleString('fa-IR')} آگهی</p>
            {filtered && (
              <button type="button" onClick={() => setParams({}, { replace: true })} className="flex items-center gap-1 text-sm font-medium text-[var(--color-brand-soft-fg)]">
                <X className="h-4 w-4" aria-hidden="true" />
                حذف فیلترها
              </button>
            )}
          </div>
        )}

        {isLoading ? (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
            {[...Array(8)].map((_, index) => <Skeleton key={index} className="h-64 rounded-2xl" />)}
          </div>
        ) : isError ? (
          <Alert status="danger">
            <AlertContent>
              <AlertTitle>خطا</AlertTitle>
              <AlertDescription>{getErrorMessage(error, 'دریافت آگهی‌ها ناموفق بود')}</AlertDescription>
            </AlertContent>
          </Alert>
        ) : shown.length === 0 ? (
          <EmptyState icon={<Megaphone className="h-6 w-6" />} title="آگهی‌ای پیدا نشد" description={filtered ? 'فیلترها را حذف کنید یا عبارت دیگری جستجو کنید.' : 'هنوز آگهی تأییدشده‌ای منتشر نشده است.'} />
        ) : (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
            {shown.map((ad) => card(ad))}
          </div>
        )}
      </div>

      {opened && <AdDetailDialog key={opened.id} ad={opened} onClose={closeDetail} onShare={share} />}
    </PublicShell>
  );
};

export default AdsWallPage;
