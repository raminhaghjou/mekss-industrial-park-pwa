import { useEffect } from 'react';

const SITE = 'کاروم';

const setMeta = (attribute, key, content) => {
  let element = document.head.querySelector(`meta[${attribute}="${key}"]`);
  if (!element) {
    element = document.createElement('meta');
    element.setAttribute(attribute, key);
    document.head.appendChild(element);
  }
  element.setAttribute('content', content);
};

const setCanonical = (href) => {
  let element = document.head.querySelector('link[rel="canonical"]');
  if (!element) {
    element = document.createElement('link');
    element.setAttribute('rel', 'canonical');
    document.head.appendChild(element);
  }
  element.setAttribute('href', href);
};

/**
 * Title, description, canonical address and index rule of the page on screen.
 * @param {{ title?: string, description?: string, path?: string, noindex?: boolean } | null} page
 */
export const useSeo = (page) => {
  const { title, description, path, noindex } = page || {};
  useEffect(() => {
    if (title) {
      const full = title.includes(SITE) ? title : `${title} | ${SITE}`;
      document.title = full;
      setMeta('property', 'og:title', full);
    }
    if (description) {
      const short = description.replace(/\s+/g, ' ').trim().slice(0, 160);
      setMeta('name', 'description', short);
      setMeta('property', 'og:description', short);
    }
    if (path) {
      const href = `${window.location.origin}${path}`;
      setCanonical(href);
      setMeta('property', 'og:url', href);
    }
    if (title) setMeta('name', 'robots', noindex ? 'noindex, nofollow' : 'index, follow');
  }, [title, description, path, noindex]);
};
