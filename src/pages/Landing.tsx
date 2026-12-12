import { Link, useParams } from "react-router-dom";
import { EventCard } from "../components/EventCard";
import { Reveal, Tilt } from "../components/ui";
import { CITIES, catOf } from "../data";
import { useSeo } from "../seo";
import {
  SEO_CATEGORIES,
  cityFromSlug,
  categorySlug,
  landingPath,
  landingSeo,
  notFoundSeo,
} from "../seoMeta";
import { useApp } from "../store";

/* A crawlable landing page per city, and per city × category. These exist so
   "house party in Chandigarh" style searches land on a real page with real
   listings instead of the map's client-side filters. */
export default function Landing() {
  const { city: cityParam, category: categoryParam } = useParams();
  const { events } = useApp();

  const city = cityFromSlug(cityParam);
  const category = categoryParam
    ? SEO_CATEGORIES.find((c) => categorySlug(c) === categoryParam) ?? null
    : null;

  const list = city
    ? events
        .filter(
          (e) =>
            e.city === city &&
            (!category || e.category === category) &&
            e.status !== "cancelled",
        )
        .sort((a, b) => +new Date(a.startsAt) - +new Date(b.startsAt))
    : [];

  const origin = typeof window === "undefined" ? "" : window.location.origin;
  useSeo(city ? landingSeo(city, category, origin, list.length) : notFoundSeo(origin));

  if (!city || (categoryParam && !category)) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <p className="font-display text-7xl font-extrabold">🧭</p>
        <h1 className="mt-4 font-display text-3xl font-extrabold">No such place on the board</h1>
        <p className="mt-2 text-inksoft">
          We only cover Chandigarh, Mohali and Panchkula — pick one of those and you're back in
          business.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {CITIES.map((c) => (
            <Link key={c} to={landingPath(c)} className="btn bg-lime">
              📍 {c}
            </Link>
          ))}
        </div>
      </div>
    );
  }

  const intro = category
    ? `Every ${category.toLowerCase()} plan on the board in ${city} — dates, areas, entry prices and capacity, straight from the organisers.`
    : `House parties, long drives, gigs and weekend plans happening in ${city}. Every plan shows its area, date, entry price and how full it is.`;

  const otherCities = CITIES.filter((c) => c !== city);
  const categoryCounts = SEO_CATEGORIES.map((name) => ({
    name,
    color: catOf(name).color,
    emoji: catOf(name).emoji,
    count: events.filter(
      (e) => e.city === city && e.category === name && e.status !== "cancelled",
    ).length,
  }));

  return (
    <div className="mx-auto max-w-[1280px] px-4 pt-8 pb-10 sm:px-6">
      <nav aria-label="Breadcrumb" className="label-mono flex flex-wrap items-center gap-1.5 text-inksoft">
        <Link to="/" className="hover:text-violet">adda.</Link>
        <span aria-hidden>/</span>
        {category ? (
          <>
            <Link to={landingPath(city)} className="hover:text-violet">{city}</Link>
            <span aria-hidden>/</span>
            <span className="text-ink">{category}</span>
          </>
        ) : (
          <span className="text-ink">{city}</span>
        )}
      </nav>

      <span className="sticker mt-5 -rotate-2 bg-lime">📍 {city} · tricity</span>
      <h1 className="mt-4 font-display text-5xl leading-none font-extrabold sm:text-6xl">
        {category ? (
          <>
            {category} in <span className="text-violet">{city}</span>
          </>
        ) : (
          <>
            Events in <span className="text-violet">{city}</span>
          </>
        )}
      </h1>
      <p className="mt-3 max-w-2xl text-inksoft">{intro}</p>

      <div className="mt-5 flex flex-wrap gap-2">
        <span className="sticker bg-card">📌 {list.length} live {list.length === 1 ? "plan" : "plans"}</span>
        <Link to="/map" className="sticker bg-cyan hover:bg-cyan/80">🗺 open the map</Link>
        <Link to="/create" className="sticker bg-sun hover:bg-sun/80">🪧 post your own</Link>
      </div>

      {/* city switcher keeps every city page one click from here */}
      <div className="mt-6 flex flex-wrap gap-2">
        {otherCities.map((c) => (
          <Link
            key={c}
            to={category ? landingPath(c, category) : landingPath(c)}
            className="btn bg-paper px-3.5 py-2 text-sm"
          >
            📍 {c}
          </Link>
        ))}
        {category && (
          <Link to={landingPath(city)} className="btn bg-slab px-3.5 py-2 text-sm text-lime">
            all {city} plans
          </Link>
        )}
      </div>

      {list.length > 0 ? (
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((e, i) => (
            <Reveal key={e.id} delay={Math.min(i, 6) * 0.05}>
              <Tilt>
                <EventCard event={e} />
              </Tilt>
            </Reveal>
          ))}
        </div>
      ) : (
        <div className="mt-8 rounded-[22px] border-[2.5px] border-dashed border-ink bg-card p-8 text-center">
          <p className="font-display text-3xl font-extrabold">
            Nothing here {category ? `for ${category.toLowerCase()}` : "yet"} 🙈
          </p>
          <p className="mx-auto mt-2 max-w-md text-inksoft">
            {category
              ? `No ${category.toLowerCase()} plans are live in ${city} right now. Check the other vibes, or post the first one.`
              : `No live plans in ${city} at the moment. The map still has everything across the Tricity.`}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link to="/create" className="btn bg-lime">🪧 Create an event</Link>
            <Link to="/map" className="btn bg-card">🗺 Open the map</Link>
          </div>
        </div>
      )}

      {/* category hub — internal links for people and crawlers */}
      <section className="mt-12" aria-labelledby="browse-city">
        <h2 id="browse-city" className="font-display text-3xl font-extrabold">
          Browse {city} by vibe
        </h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {categoryCounts.map(({ name, count, color, emoji }) => (
            <Link
              key={name}
              to={landingPath(city, name)}
              className={`flex items-center gap-3 rounded-2xl border-2 border-ink px-4 py-3 transition hover:-translate-y-0.5 ${
                category === name ? "bg-lime" : "bg-card"
              }`}
            >
              <span
                className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border-2 border-ink text-lg"
                style={{ background: color }}
              >
                {emoji}
              </span>
              <span className="min-w-0">
                <span className="block truncate font-display text-sm font-extrabold">
                  {name} in {city}
                </span>
                <span className="label-mono block text-inksoft">
                  {count} live {count === 1 ? "plan" : "plans"}
                </span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      <p className="mt-8 font-mono text-[11px] text-inksoft">
        Looking somewhere else?{" "}
        {CITIES.map((c, i) => (
          <span key={c}>
            {i > 0 && " · "}
            <Link to={landingPath(c)} className="underline hover:text-violet">
              events in {c}
            </Link>
          </span>
        ))}
        {" · "}
        <Link to="/map" className="underline hover:text-violet">
          the full Tricity map
        </Link>
      </p>
    </div>
  );
}
