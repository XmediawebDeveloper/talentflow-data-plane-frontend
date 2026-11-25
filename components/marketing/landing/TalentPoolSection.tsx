"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import { CopyCheck, ScanText, Search, Sparkles, Upload } from "lucide-react";
import { DISPLAY } from "../fonts";
import { H2, LEAD, SECTION, SHELL } from "../layout";
import { ArrowLink, Cta } from "../Cta";
import { RevealGroup, RevealHeading } from "../motion";
import { DASHBOARD_HREF, useSignedIn } from "../session";
import { CARD, ICON_TILE, RULE, PHONE_RAIL, PHONE_RAIL_ITEM } from "./shared";

/** v2 §5 — Resume Database. */
const FACTS = [
  {
    icon: Upload,
    title: "Bulk upload",
    text: "Up to 100 resumes at once in PDF, DOC, DOCX, RTF or TXT.",
  },
  {
    icon: CopyCheck,
    title: "Duplicate detection",
    text: "The same candidate is never stored twice. New versions are tracked.",
  },
  {
    icon: ScanText,
    title: "Auto-parsed profiles",
    text: "Skills, experience, education, projects, certifications, links and notice period are pulled out for you.",
  },
  {
    icon: Search,
    title: "Find anyone fast",
    text: "Search by name, skill, job title, experience or location, and filter by date, company and more.",
  },
];

/** v2 §6 — AI Talent Match. */
const MATCH_POINTS = [
  { title: "Instant ranking.", text: "Every candidate gets a match score from 1 to 10." },
  { title: "Shortlist or reject", text: "with one click." },
  { title: "Send to Scoring.", text: "Move your shortlist straight into detailed Resume Scoring." },
];

const FIT_LABELS = [
  { label: "Excellent", tone: "bg-mkt-cyan/12 text-mkt-cyan-ink" },
  { label: "Good", tone: "bg-mkt-accent/10 text-mkt-accent" },
  { label: "Moderate", tone: "bg-mkt-amber/15 text-mkt-amber-ink" },
  { label: "Low", tone: "bg-slate-900/[0.06] text-slate-600 dark:bg-white/10 dark:text-slate-300" },
];

function TalentMatchCard({ href }: { href: string }) {
  return (
    <div className={`${CARD} flex h-full flex-col p-5 sm:p-7`}>
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className={ICON_TILE}>
          <Sparkles className="h-[18px] w-[18px]" />
        </span>
        <h3 className={`${DISPLAY} text-lg font-bold tracking-[-0.025em] text-mkt-ink sm:text-xl`}>AI Talent Match</h3>
      </div>
      <p className={`${DISPLAY} mt-4 text-base font-bold tracking-[-0.02em] text-mkt-ink sm:text-lg`}>
        Your best candidates, found in seconds.
      </p>
      <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400 sm:text-[15px]">
        Pick a job. AI searches your whole resume database and ranks the best fits first.
      </p>

      <ul className={`mt-5 space-y-2.5 border-t pt-5 text-sm leading-relaxed text-slate-600 dark:text-slate-400 ${RULE}`}>
        {MATCH_POINTS.map((p) => (
          <li key={p.title}>
            <span className="font-semibold text-mkt-ink">{p.title}</span> {p.text}
          </li>
        ))}
      </ul>

      <div className="mt-5">
        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Clear labels at a glance</p>
        <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Fit labels">
          {FIT_LABELS.map((fit) => (
            <li key={fit.label} className={`rounded-full px-2.5 py-1 text-xs font-semibold ${fit.tone}`}>
              {fit.label} fit
            </li>
          ))}
        </ul>
      </div>

      <p className="mt-auto pt-6">
        <ArrowLink href={href}>Find my top candidates</ArrowLink>
      </p>
    </div>
  );
}

/**
 * Phones: advance the swipe row one card every `ms`, looping back to the
 * first. Paused while the row is off screen, while it is being touched (and
 * for one beat after), and entirely under reduced motion or from sm up.
 */
function useAutoAdvance(ref: React.RefObject<HTMLElement | null>, ms = 3000) {
  useEffect(() => {
    const rail = ref.current?.querySelector<HTMLElement>("ul");
    if (!rail) return;
    const phone = window.matchMedia("(max-width: 639px)");
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false;
    let heldUntil = 0;

    const step = () => {
      if (!phone.matches || still.matches || !visible || document.hidden || Date.now() < heldUntil) return;
      const items = Array.from(rail.children) as HTMLElement[];
      if (items.length < 2) return;
      const pad = parseFloat(getComputedStyle(rail).paddingLeft) || 0;
      const at = items.findIndex((li) => li.offsetLeft - pad >= rail.scrollLeft - 4);
      const next = at < 0 || at >= items.length - 1 || rail.scrollLeft + rail.clientWidth >= rail.scrollWidth - 4 ? 0 : at + 1;
      rail.scrollTo({ left: items[next].offsetLeft - pad, behavior: "smooth" });
    };
    const hold = () => { heldUntil = Date.now() + ms * 2; };

    const io = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; }, { threshold: 0.5 });
    io.observe(rail);
    rail.addEventListener("pointerdown", hold, { passive: true });
    rail.addEventListener("touchstart", hold, { passive: true });
    const id = window.setInterval(step, ms);
    return () => {
      window.clearInterval(id);
      io.disconnect();
      rail.removeEventListener("pointerdown", hold);
      rail.removeEventListener("touchstart", hold);
    };
  }, [ref, ms]);
}

export function TalentPoolSection() {
  const signedIn = useSignedIn();
  const start = signedIn ? DASHBOARD_HREF : "/signup";
  const railWrap = useRef<HTMLDivElement>(null);
  useAutoAdvance(railWrap);
  return (
    <section aria-labelledby="talent-pool-heading" className={`${SECTION} relative overflow-hidden bg-mkt-navy text-white`}>
      {/* Figma: the resume-database desk photo under a navy wash, darker on the
          left where the copy sits, so the laptop shows through on the right. */}
      <Image
        src="/marketing/home/resume-database.webp"
        alt=""
        aria-hidden="true"
        fill
        sizes="100vw"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-right"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,color-mix(in_srgb,var(--mkt-navy)_88%,transparent)_0%,color-mix(in_srgb,var(--mkt-navy)_78%,transparent)_50%,color-mix(in_srgb,var(--mkt-navy)_45%,transparent)_100%)] max-lg:bg-[color-mix(in_srgb,var(--mkt-navy)_86%,transparent)]"
      />
      <div className={`${SHELL} relative`}>
        <p className="text-sm font-semibold text-white/85">Resume Database</p>
        <RevealHeading
          id="talent-pool-heading"
          text="All your resumes. Organised. Searchable. Ready."
          className={`${H2} mt-2 !text-white`}
        />
        <RevealGroup>
          <p data-reveal className={`${LEAD} !text-white/80`}>
            Your private talent pool that gets more valuable with every hire.
          </p>
        </RevealGroup>

        {/* lg+: facts and AI Talent Match side by side to keep the section short. */}
        <div className="mt-8 max-w-[52rem] sm:mt-14 lg:grid lg:max-w-none lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-5">
          <div ref={railWrap}>
            <RevealGroup as="ul" className={`grid grid-cols-1 gap-4 sm:grid-cols-2 lg:gap-5 ${PHONE_RAIL}`} stagger={0.08}>
              {FACTS.map(({ icon: Icon, title, text }) => (
                <li key={title} data-reveal className={`${CARD} p-5 sm:p-6 ${PHONE_RAIL_ITEM}`}>
                  <div className="flex items-center gap-3">
                    <span aria-hidden="true" className={`${ICON_TILE} shrink-0`}>
                      <Icon className="h-[18px] w-[18px]" />
                    </span>
                    <h3 className={`${DISPLAY} text-base font-bold tracking-[-0.02em] text-mkt-ink sm:text-lg`}>{title}</h3>
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{text}</p>
                </li>
              ))}
            </RevealGroup>
            <p className="mt-5 max-w-2xl text-sm leading-relaxed text-white/75">
              <span className="font-semibold text-white">Folders and archive.</span> Organise resumes your way
              and download them as ZIP.{" "}
              <span className="font-semibold text-white">Full candidate history.</span> Every score, test and
              interview for a candidate on one card.
            </p>
          </div>

          <RevealGroup y={40} className="mt-5 sm:mt-6 lg:mt-0">
            <div data-reveal className="h-full">
              <TalentMatchCard href={start} />
            </div>
          </RevealGroup>
        </div>

        <div className="mt-8 flex flex-wrap items-center gap-x-8 gap-y-4 sm:mt-10">
          <Cta href={start} variant="light" size="sm">
            Upload resumes
          </Cta>
          <ArrowLink href="/features" className="!text-white focus-visible:ring-white">
            Explore the Resume Database and AI Talent Match
          </ArrowLink>
        </div>
      </div>
    </section>
  );
}
