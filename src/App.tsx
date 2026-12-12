import { Suspense, lazy, useEffect, useRef } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Footer, Nav } from "./components/Nav";
import { CookieBanner } from "./components/CookieBanner";
import { analyticsAllowed } from "./consent";
import { ConfettiOverlay, SparkleTrail, ToastStack } from "./components/ui";
import Home from "./pages/Home";
import NotFound from "./pages/NotFound";
import { useSeo } from "./seo";
import { notFoundSeo, staticSeo } from "./seoMeta";

/* Everything except the landing page is split out, so a first visit only
   downloads the feed it actually renders. */
const Explore = lazy(() => import("./pages/Explore"));
const MapView = lazy(() => import("./pages/MapView"));
const EventDetail = lazy(() => import("./pages/EventDetail"));
const Create = lazy(() => import("./pages/Create"));
const Promote = lazy(() => import("./pages/Promote"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Feedback = lazy(() => import("./pages/Feedback"));
const Login = lazy(() => import("./pages/Login"));
const EatOut = lazy(() => import("./pages/EatOut"));
const Safety = lazy(() => import("./pages/Safety"));
const Help = lazy(() => import("./pages/Help"));
const Admin = lazy(() => import("./pages/Admin"));
const AdminLogin = lazy(() => import("./pages/AdminLogin"));
const Landing = lazy(() => import("./pages/Landing"));

/* Paths whose page component sets its own head (event pages, landings). */
const DYNAMIC_PATH = /^\/(?:events\/[^/]+|events-in\/[^/]+(?:\/[^/]+)?)\/?$/;

function RouteSeo() {
  const { pathname } = useLocation();
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const meta = staticSeo(pathname, origin) ?? (DYNAMIC_PATH.test(pathname) ? null : notFoundSeo(origin));
  useSeo(meta);
  return null;
}

/* GA4 is loaded by the Worker when GA_MEASUREMENT_ID is set; this reports the
   client-side route changes the initial page_view can't see. */
function Analytics() {
  const { pathname, search } = useLocation();
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const gtag = (window as unknown as { gtag?: (...args: unknown[]) => void }).gtag;
    if (typeof gtag === "function" && analyticsAllowed()) {
      gtag("event", "page_view", {
        page_path: pathname + search,
        page_location: window.location.href,
      });
    }
  }, [pathname, search]);
  return null;
}

function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function PageLoading() {
  return (
    <div className="mx-auto grid min-h-[55vh] max-w-[1280px] place-items-center px-4">
      <p className="label-mono animate-pulse text-inksoft">loading…</p>
    </div>
  );
}

export default function App() {
  return (
    <div className="flex min-h-screen flex-col">
      <ScrollTop />
      <RouteSeo />
      <Analytics />
      <Nav />
      <main className="flex-1">
        <Suspense fallback={<PageLoading />}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/explore" element={<Explore />} />
            <Route path="/map" element={<MapView />} />
            <Route path="/events/:id" element={<EventDetail />} />
            <Route path="/events-in/:city" element={<Landing />} />
            <Route path="/events-in/:city/:category" element={<Landing />} />
            <Route path="/create" element={<Create />} />
            <Route path="/promote" element={<Promote />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/feedback" element={<Feedback />} />
            <Route path="/login" element={<Login />} />
            <Route path="/eat-out" element={<EatOut />} />
            <Route path="/safety" element={<Safety />} />
            <Route path="/help" element={<Help />} />
            <Route path="/admin/login" element={<AdminLogin />} />
            <Route path="/admin" element={<Navigate to="/duck" replace />} />
            <Route path="/duck" element={<Admin />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </main>
      <Footer />
      <ToastStack />
      <ConfettiOverlay />
      <SparkleTrail />
      <CookieBanner />
    </div>
  );
}
