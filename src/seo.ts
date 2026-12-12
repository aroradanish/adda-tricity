/* Client-side head updates for SPA navigation. The Worker writes the same
   tags into the served HTML for crawlers; this keeps them correct when a
   visitor moves between pages without a reload. */
import { useEffect } from "react";
import { DEFAULT_IMAGE, type SeoMeta } from "./seoMeta";

const origin = () =>
  typeof window === "undefined" ? "" : window.location.origin;

const absolute = (value: string) =>
  /^https?:\/\//i.test(value)
    ? value
    : `${origin()}${value.startsWith("/") ? "" : "/"}${value}`;

function setMeta(attr: "name" | "property", key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function setLink(rel: string, href: string) {
  let el = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  if (!el) {
    el = document.createElement("link");
    el.setAttribute("rel", rel);
    document.head.appendChild(el);
  }
  el.setAttribute("href", href);
}

export function applySeo(meta: SeoMeta) {
  const url = `${origin()}${meta.path}`;
  const image = absolute(meta.image || DEFAULT_IMAGE);

  document.title = meta.title;

  setMeta("name", "description", meta.description);
  setMeta("name", "robots", meta.noindex ? "noindex, nofollow" : "index, follow");

  /* a soft 404 has nothing canonical to point at */
  if (meta.path !== "/404") setLink("canonical", url);

  setMeta("property", "og:title", meta.title);
  setMeta("property", "og:description", meta.description);
  setMeta("property", "og:url", url);
  setMeta("property", "og:type", meta.type ?? "website");
  setMeta("property", "og:site_name", "adda.");
  setMeta("property", "og:locale", "en_IN");
  setMeta("property", "og:image", image);
  setMeta("property", "og:image:alt", meta.title);

  setMeta("name", "twitter:card", "summary_large_image");
  setMeta("name", "twitter:title", meta.title);
  setMeta("name", "twitter:description", meta.description);
  setMeta("name", "twitter:image", image);

  const nodes = meta.jsonLd ?? [];
  const id = "seo-jsonld";
  let script = document.getElementById(id) as HTMLScriptElement | null;
  if (nodes.length === 0) {
    script?.remove();
    return;
  }
  if (!script) {
    script = document.createElement("script");
    script.id = id;
    script.type = "application/ld+json";
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify({ "@context": "https://schema.org", "@graph": nodes });
}

/** Applies page metadata after render; re-runs only when the values change. */
export function useSeo(meta: SeoMeta | null) {
  const key = meta ? JSON.stringify(meta) : "";
  useEffect(() => {
    if (meta) applySeo(meta);
    // the serialized meta above is the real dependency
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}
