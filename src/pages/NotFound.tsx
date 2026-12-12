import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { useSeo } from "../seo";
import { notFoundSeo } from "../seoMeta";

export default function NotFound() {
  useSeo(notFoundSeo(typeof window === "undefined" ? "" : window.location.origin));
  return (
    <div className="relative mx-auto grid min-h-[70vh] max-w-[1000px] items-center px-4 py-16 sm:px-6">
      <div className="pointer-events-none absolute inset-0 dotgrid opacity-40" />
      <div className="relative">
        <span className="sticker -rotate-2 bg-sun">404 · nothing at this address</span>
        <h1 className="mt-5 font-display text-[18vw] leading-[0.8] font-extrabold sm:text-8xl">
          LOST <span className="text-hot">IN</span>
          <br />
          THE TRICITY
        </h1>
        <p className="mt-4 max-w-lg text-lg text-inksoft">
          This page doesn't exist — the link may be old, or the event may have been removed by its
          organiser. Nothing is broken on your side.
        </p>
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="mt-7 flex flex-wrap gap-3"
        >
          <Link to="/" className="btn btn-lg bg-lime">
            Back to the event feed
          </Link>
          <Link to="/map" className="btn btn-lg bg-card">
            Open the map
          </Link>
          <Link to="/help" className="btn btn-lg bg-card">
            Get help
          </Link>
        </motion.div>
      </div>
    </div>
  );
}
