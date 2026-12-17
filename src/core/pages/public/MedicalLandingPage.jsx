import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useInView } from "framer-motion";
import {
  Stethoscope, ShieldCheck, Heart, FlaskConical, Building, Phone, PhoneCall, Search, Loader2,
  Quote, Users, Target, Eye, Megaphone, Newspaper, CalendarDays, CalendarClock, ArrowRight, Plus,
  Pill, Syringe, Activity, HeartPulse, Baby, BadgeCheck, Clock, GraduationCap, Briefcase, Award, BookOpen,
} from "lucide-react";
import { Card } from "../../../components/ui/card";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { Input } from "../../../components/ui/input";
import { useToast } from "../../components/common.jsx";
import {
  CmsSection, HeroSlider, Reveal, HoverLift, HomeSkeleton, AboutSlider, GalleryGrid,
  FaqAccordion, CtaBanner, cmsLink,
} from "./HomePage.jsx";
import pub from "../../api/publicApi.js";
import { isColdError, useColdRetry } from "../../api/warmup.js";
import { useOrgConfig } from "../../context/OrgConfigContext.jsx";
import { useLang } from "../../context/LanguageContext.jsx";

// ---------------------------------------------------------------------------
// Primary Health Care landing page — /site/medical.
// Visual identity: a calm, trust-focused CLINICAL / HEALTHCARE site — soft
// rounded cards, teal + emerald badges, centred headings with a medical-cross
// divider, and clear doctor / clinic timetable cards.
//
// Data: hero + CMS blocks come from CMS page "medical"; live doctors, welfare
// schemes and branches from the public API; Services, News & Events, Notice
// Board, Success Stories, About (+ 10-image slider), Gallery, FAQ and the
// Chairman message are wired exactly like the GBSKS home page
// (GET /api/public/home + /news?panel=public).
//
// Layout (top → bottom):
//   Hero → Chairman message (full width) → stats → track appointment → hotline
//   → About → Services → CMS blocks (doctors, timetable, labs…) → Welfare
//   → Branches → Notice Board → News & Events → Stories → Gallery → FAQ → CTA
// ---------------------------------------------------------------------------

const DEFAULT_HERO = {
  heading: "Primary Health Care Project",
  subheading:
    "Affordable OPD & IPD care, diagnostics, pharmacy and welfare discount schemes — delivered with dignity across every branch.",
};

// Shown in the timetable strip only while no doctor has a schedule yet. Edit freely.
const DEFAULT_CLINIC_BADGES = [
  { icon: CalendarClock, label: "Manda 3–5 PM" },
  { icon: CalendarClock, label: "Wednesday 9 AM–5 PM" },
  { icon: BadgeCheck, label: "60 BDT Health Card & Free Medicines" },
];

const SERVICE_ICON = {
  medical: Stethoscope, doctor: Stethoscope, heart: Heart, lab: FlaskConical, pharmacy: Pill, medicine: Pill,
  vaccine: Syringe, emergency: Activity, care: HeartPulse, mother: Baby, child: Baby, card: BadgeCheck, branch: Building,
};
const serviceIcon = (s) => SERVICE_ICON[String(s?.icon || "").trim().toLowerCase()] || HeartPulse;
const SOFT_TINTS = [
  "bg-teal-50 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300",
  "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
  "bg-rose-50 text-rose-600 dark:bg-rose-900/30 dark:text-rose-300",
  "bg-sky-50 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300",
];

const isExternalHref = (href) => /^(https?:)?\/\//i.test(String(href || "").trim());


// --- CMS Impact Counters ----------------------------------------------------
// Cards come from homeData.impactCounters (Super Admin -> Website CMS -> Impact
// Counters). Each card: label, icon, value, prefix and suffix; only active cards
// show and they follow the dashboard's order. The count-up below is the exact
// AnimatedCounter used on the GBSKS home page.
const IMPACT_ICON = {
  school: GraduationCap, training: Briefcase, medical: Stethoscope, heart: Heart,
  staff: Users, users: Users, award: Award, building: Building, donor: Heart, patients: Stethoscope,
  // friendly aliases so any reasonable icon key typed in the CMS still resolves
  graduation: GraduationCap, students: GraduationCap, trainees: Briefcase, course: BookOpen,
  doctor: Stethoscope, hospital: Stethoscope, branch: Building, branches: Building,
};
const impactIcon = (key) => IMPACT_ICON[String(key || "").trim().toLowerCase()] || Building;

// Splits a counter value into prefix / number / suffix so that numbers typed any
// way in the CMS animate correctly:
//   3100       -> { prefix: "",  target: 3100,  suffix: "" }
//   "3,100+"   -> { prefix: "",  target: 3100,  suffix: "+" }
//   "৳ 1.5M"   -> { prefix: "৳ ", target: 1.5,   suffix: "M", decimals: 1 }
//   "N/A"      -> { text: "N/A" }   (no digits -> shown as-is, not animated)
const COUNTER_RE = /^([^\d\-.,]*?)(-?\d[\d,]*(?:\.\d+)?|-?\.\d+)\s*(.*)$/;
function parseCounterValue(raw) {
  if (typeof raw === "number") {
    if (!Number.isFinite(raw)) return { prefix: "", target: 0, decimals: 0, suffix: "" };
    const dec = String(raw).includes(".") ? String(raw).split(".")[1].length : 0;
    return { prefix: "", target: raw, decimals: Math.min(dec, 2), suffix: "" };
  }
  const str = String(raw ?? "").trim();
  if (!str) return { prefix: "", target: 0, decimals: 0, suffix: "" };
  const m = str.match(COUNTER_RE);
  if (!m) return { text: str };
  const numStr = m[2].replace(/,/g, "");
  const target = parseFloat(numStr);
  if (!Number.isFinite(target)) return { text: str };
  const dec = numStr.includes(".") ? numStr.split(".")[1].length : 0;
  return { prefix: m[1], target, decimals: Math.min(dec, 2), suffix: m[3] };
}

// Animated count-up (Framer Motion `useInView`): the number rolls from 0 up to
// its target — with thousands separators and any prefix / suffix kept — the
// first time the card scrolls into view. If the CMS value later changes it
// glides from what is on screen to the new number. Respects reduced-motion.
function AnimatedCounter({ value = 0, prefix = "", suffix = "", duration = 1800, className }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: "-40px" });
  const parsed = useMemo(() => parseCounterValue(value), [value]);
  const target = parsed.target ?? 0;
  const decimals = parsed.decimals ?? 0;
  const [display, setDisplay] = useState(0);
  const shown = useRef(0);

  useEffect(() => {
    if (!inView || parsed.text !== undefined) return undefined;
    const reduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    if (reduced || duration <= 0 || shown.current === target) {
      shown.current = target;
      setDisplay(target);
      return undefined;
    }
    const from = shown.current;
    const start = performance.now();
    let raf;
    const tick = (now) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 4); // easeOutQuart: fast start, soft landing
      const v = p >= 1 ? target : from + (target - from) * eased;
      shown.current = v;
      setDisplay(v);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inView, target, duration, parsed.text]);

  if (parsed.text !== undefined) return <span ref={ref} className={className}>{parsed.text}</span>;

  const fmt = (n) => (decimals ? n : Math.round(n)).toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  const pre = parsed.prefix || prefix;
  const suf = parsed.suffix || suffix;
  return (
    <span ref={ref} className={className} aria-label={`${pre}${fmt(target)}${suf}`}>
      {pre}{fmt(display)}{suf}
    </span>
  );
}

// --- Centred heading with a medical-cross divider ---------------------------
function CareHeader({ badge, title, desc, action }) {
  return (
    <div className="mx-auto mb-10 w-full text-center">
      {badge && (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-100 px-3 py-1 text-xs font-semibold text-teal-800 dark:bg-teal-900/40 dark:text-teal-300 brand-subheading">
          <Plus className="h-3.5 w-3.5" /> {badge}
        </span>
      )}
      <h2 className="mt-3 text-2xl font-bold tracking-tight brand-heading md:text-3xl">{title}</h2>
      <div className="mx-auto mt-3 flex w-full max-w-xs items-center gap-3 text-teal-500">
        <span className="h-px flex-1 bg-gradient-to-r from-transparent to-teal-300" />
        <Plus className="h-4 w-4" />
        <span className="h-px flex-1 bg-gradient-to-l from-transparent to-teal-300" />
      </div>
      {desc && <p className="mx-auto mt-4 w-full max-w-none leading-relaxed text-muted-foreground whitespace-pre-line">{desc}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

function CareSection({ id, tone = "plain", children }) {
  const bg = tone === "soft"
    ? "bg-gradient-to-b from-teal-50/80 to-white dark:from-teal-950/20 dark:to-background"
    : tone === "rose"
      ? "bg-gradient-to-b from-rose-50/60 to-white dark:from-rose-950/10 dark:to-background"
      : "";
  return (
    <section id={id} className={`scroll-mt-20 ${bg}`}>
      <div className="mx-auto w-full max-w-7xl px-4 py-14">{children}</div>
    </section>
  );
}

export default function MedicalLandingPage() {
  const { money, org: orgCfg, phone: fmtPhone, date } = useOrgConfig();
  const { t } = useLang();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [round, setFailedRound] = useColdRetry();

  useEffect(() => {
    let alive = true;
    let cold = false;
    const soft = (fallback) => (error) => {
      if (isColdError(error)) cold = true;
      return fallback;
    };
    Promise.all([
      pub.get("/pages/medical").catch(soft(({ data: {} }))),
      pub.get("/doctors").catch(soft(({ data: { items: [] } }))),
      pub.get("/welfare-schemes").catch(soft(({ data: { items: [] } }))),
      pub.get("/services", { params: { project: "medical" } }).catch(soft(({ data: { items: [] } }))),
      pub.get("/branches", { params: { project: "medical" } }).catch(soft(({ data: { items: [] } }))),
      pub.get("/projects").catch(soft(({ data: { items: [] } }))),
      // Same sources the GBSKS home page uses for News / About / Gallery / FAQ /
      // Stories / Chairman message.
      pub.get("/home").catch(soft(({ data: null }))),
      pub.get("/news", { params: { panel: "public" } }).catch(soft(({ data: { items: [] } }))),
      pub.get("/stories").catch(soft(({ data: { items: [] } }))),
    ])
      .then(([page, doctors, schemes, services, branches, projects, home, news, stories]) => {
        if (!alive) return;
        const next = {
          page: page.data?.page || null,
          doctors: doctors.data?.items || [],
          schemes: schemes.data?.items || [],
          services: services.data?.items || [],
          branches: branches.data?.items || [],
          project: (projects.data?.items || []).find((p) => p.key === "medical") || null,
          home: home.data || {},
          allNews: news.data?.items || [],
          stories: stories.data?.items || [],
        };
        // A failed retry never overwrites content that already loaded.
        setData((prev) => (cold && prev ? prev : next));
      })
      .finally(() => {
        if (!alive) return;
        setLoading(false);
        if (cold) setFailedRound(round);
      });
    return () => { alive = false; };
  }, [round, setFailedRound]);

  const sections = useMemo(
    () => [...(data?.page?.sections || [])].filter((s) => s.isActive !== false).sort((a, b) => (a.order || 0) - (b.order || 0)),
    [data],
  );

  // Skeleton until the first load settles (includes the backend wake-up).
  if (loading) return <HomeSkeleton />;

  const home = data?.home || {};
  const org = home.organization || orgCfg || {};
  const hero = data?.page?.hero || {};
  const doctors = data?.doctors || [];
  const schemes = data?.schemes || [];
  const branches = data?.branches || [];
  const homeSections = [...(home.page?.sections || [])].filter((s) => s.isActive !== false).sort((a, b) => (a.order || 0) - (b.order || 0));

  // ---- Hero slides ---------------------------------------------------------
  const cmsSlides = (hero.slides || []).filter((s) => s && (s.image || s.heading || s.subheading)).slice(0, 5);
  const slides = cmsSlides.length
    ? cmsSlides
    : [{
        image: hero.image,
        heading: hero.heading || data?.page?.title || DEFAULT_HERO.heading,
        subheading: hero.subheading || data?.project?.description || DEFAULT_HERO.subheading,
        ctaLabel: hero.ctaLabel || "Book Doctor Appointment",
        ctaLink: hero.ctaLink || "/site/apply?type=doctor-appointment&project=medical",
      }];

  // ---- Chairman message (about.leadership → CMS leadership block) ----------
  const aboutSingleton = home.about || {};
  const leadershipItem = [...sections, ...homeSections].find((s) => s.type === "leadership")?.items?.[0];
  const chairman = aboutSingleton.leadershipMessage || aboutSingleton.leadershipName
    ? { message: aboutSingleton.leadershipMessage, name: aboutSingleton.leadershipName, title: aboutSingleton.leadershipTitle, photo: aboutSingleton.leadershipPhoto }
    : leadershipItem
      ? { message: leadershipItem.text, name: leadershipItem.title, title: leadershipItem.label, photo: leadershipItem.image }
      : null;

  // ---- About (story, mission/vision, up-to-10-image slider) ----------------
  const aboutSec = sections.find((s) => s.type === "about") || null;
  const secItems = aboutSec?.items || [];
  const findItem = (re) => secItems.find((it) => re.test(String(it.label || it.icon || it.title || "").toLowerCase()));
  const missionItem = findItem(/mission/);
  const visionItem = findItem(/vision/);
  const aboutImages = (aboutSingleton.images || []).filter((i) => i && i.image);
  const about = {
    heading: aboutSec?.title || aboutSingleton.heading || "About Primary Health Care",
    subheading: aboutSec?.subtitle || aboutSingleton.subheading || "Who we are",
    story: aboutSec?.body || aboutSingleton.story || org.about,
    missionTitle: missionItem?.title || aboutSingleton.missionTitle || "Our Mission",
    missionText: missionItem?.text || aboutSingleton.missionText,
    visionTitle: visionItem?.title || aboutSingleton.visionTitle || "Our Vision",
    visionText: visionItem?.text || aboutSingleton.visionText,
    images: aboutImages.length ? aboutImages : (aboutSec?.image ? [{ image: aboutSec.image }] : []),
  };
  const hasAbout = Boolean(about.story || about.missionText || about.visionText || about.images.length);

  // ---- Services (project services + /home, CMS block fallback) -------------
  const svcOk = (s) => s && s.isActive !== false && s.title && (!s.projectKey || s.projectKey === "medical" || s.projectKey === "general");
  const seenSvc = new Set();
  let services = [...(data?.services || []), ...(home.services || [])].filter((s) => {
    const key = s?._id || s?.title;
    if (!svcOk(s) || seenSvc.has(key)) return false;
    seenSvc.add(key);
    return true;
  });
  const servicesSec = sections.find((s) => s.type === "services");
  if (!services.length && servicesSec?.items?.length) {
    services = servicesSec.items.map((it) => ({ title: it.title, description: it.text, link: it.link, icon: it.icon, label: it.label }));
  }

  // ---- News & Events / Notice Board (identical rules to GBSKS) -------------
  const newsItems = (data?.allNews || []).length ? data.allNews : (home.news || []);
  const notices = newsItems
    .filter((n) => n && n.isActive !== false && String(n.category || "").toLowerCase() === "notice")
    .slice(0, 6);
  const seenNews = new Set();
  const latestNews = [...(Array.isArray(home.news) ? home.news : []), ...(data?.allNews || [])]
    .filter((n) => {
      const key = n?._id || n?.slug;
      if (!n || !n.title || n.isActive === false || seenNews.has(key)) return false;
      seenNews.add(key);
      if (String(n.category || "").toLowerCase() === "notice") return false;
      const panels = Array.isArray(n.targetPanels) ? n.targetPanels : [];
      return panels.length === 0 || panels.includes("public");
    })
    .sort((a, b) => new Date(b.publishedAt || 0) - new Date(a.publishedAt || 0))
    .slice(0, 6);

  // ---- Success stories -----------------------------------------------------
  const storyPool = (data?.stories || []).length ? data.stories : (home.stories || []);
  const stories = storyPool
    .filter((s) => s && s.isActive !== false && (s.story || s.title) && (!s.projectKey || s.projectKey === "medical" || s.projectKey === "general"))
    .slice(0, 6);

  // ---- Gallery & FAQ -------------------------------------------------------
  const gallery = Array.isArray(home.gallery) ? home.gallery : [];
  const faqSec = sections.find((s) => s.type === "faq") || homeSections.find((s) => s.type === "faq") || null;

  // ---- Remaining CMS blocks (order preserved) ------------------------------
  const HANDLED = ["stats", "services", "about", "gallery", "leadership", "faq", "cta"];
  const contentSections = sections.filter((s) => !HANDLED.includes(s.type));
  const hasDoctorsSection = sections.some((s) => s.type === "doctors");
  const ctaSections = sections.filter((s) => s.type === "cta");

  // ---- Doctor / clinic timetable (live doctor schedules) -------------------
  const timetable = doctors.filter((d) => Array.isArray(d.schedule) && d.schedule.length).slice(0, 8);

  // ---- Impact counters (CMS -> Impact Counters tab) ------------------------
  // Active cards only, in dashboard order. Until at least one active card
  // exists, live platform numbers are shown so the strip is never empty.
  const cmsCounters = (Array.isArray(home.impactCounters) ? home.impactCounters : [])
    .filter((c) => c && c.isActive !== false && c.label)
    .sort((a, b) => (a.order || 0) - (b.order || 0));
  const liveStats = home.stats || {};
  const impactCards = cmsCounters.length
    ? cmsCounters
    : [
        { label: "Registered doctors", icon: "doctor", value: doctors.length },
        { label: "Service branches", icon: "building", value: branches.length },
        { label: "Total Patients Served", icon: "patients", value: liveStats.patients || 0 },
        { label: "Welfare schemes", icon: "heart", value: schemes.length },
      ];

  return (
    <div className="w-full">
      {/* Hero — animated CMS-driven slider (auto-rotating, cross-fade). */}
      <HeroSlider slides={slides} org={org} page={data?.page} t={t} />

      {/* Chairman's message — full width, straight under the hero. */}
      {chairman && (chairman.message || chairman.name) && (
        <section className="w-full bg-gradient-to-b from-teal-50 to-white dark:from-teal-950/20 dark:to-background">
          <div className="mx-auto w-full max-w-7xl px-4 py-10">
            <Reveal className="w-full">
              <div className="relative w-full overflow-hidden rounded-[2rem] border border-teal-100 bg-white p-6 shadow-sm dark:border-teal-900/40 dark:bg-card md:p-10">
                <div className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full bg-teal-100/70 dark:bg-teal-900/20" />
                <Plus className="pointer-events-none absolute right-8 top-8 h-16 w-16 text-teal-200 dark:text-teal-800" />
                <div className="relative flex w-full flex-col items-center gap-6 md:flex-row md:items-start md:gap-10">
                  <div className="flex shrink-0 flex-col items-center gap-3 text-center">
                    {chairman.photo ? (
                      <img src={chairman.photo} alt={chairman.name || "Chairman"} className="h-36 w-36 rounded-full border-4 border-white object-cover shadow-lg ring-4 ring-teal-200 dark:border-card dark:ring-teal-800" />
                    ) : (
                      <div className="flex h-36 w-36 items-center justify-center rounded-full bg-teal-100 text-teal-700 ring-4 ring-teal-200"><Users className="h-12 w-12" /></div>
                    )}
                    <div className="leading-tight">
                      {chairman.name && <div className="text-lg font-bold">{chairman.name}</div>}
                      {chairman.title && <div className="mt-1 text-sm font-medium text-teal-700 dark:text-teal-400">{chairman.title}</div>}
                    </div>
                  </div>
                  <div className="w-full">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-100 px-3 py-1 text-xs font-semibold text-teal-800 dark:bg-teal-900/40 dark:text-teal-300 brand-subheading">
                      <Heart className="h-3.5 w-3.5" /> Message from the Chairman
                    </span>
                    <Quote className="my-3 h-8 w-8 text-teal-300" />
                    {chairman.message && <p className="w-full whitespace-pre-line text-base leading-relaxed text-muted-foreground md:text-lg">{chairman.message}</p>}
                  </div>
                </div>
              </div>
            </Reveal>
          </div>
        </section>
      )}

      {/* Animated stat strip */}
      <section className="border-b bg-white dark:bg-background">
        <div className="mx-auto w-full max-w-7xl px-4 py-10">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {impactCards.map((c, i) => {
              const Icon = impactIcon(c.icon);
              return (
                <Reveal key={c._id || c.label || i} delay={i * 0.07} className="h-full">
                  <HoverLift className="h-full">
                    <Card className="h-full rounded-3xl border-teal-100 p-5 dark:border-teal-900/40">
                      <div className={`mb-3 flex h-11 w-11 items-center justify-center rounded-2xl ${SOFT_TINTS[i % SOFT_TINTS.length]}`}><Icon className="h-6 w-6" /></div>
                      <div className="text-3xl font-extrabold tabular-nums md:text-4xl">
                        <AnimatedCounter value={c.value} prefix={c.prefix || ""} suffix={c.suffix || ""} />
                      </div>
                      <div className="mt-1 text-sm text-muted-foreground">{c.label}</div>
                    </Card>
                  </HoverLift>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>

      {/* Track Appointment — public lookup by phone or appointment ID. */}
      <Reveal>
        <TrackAppointmentWidget doctors={doctors} org={org} />
      </Reveal>

      {/* Emergency hotline — prominent, always-visible call bar. */}
      {(org.hotline || org.phone) && (
        <Reveal>
          <section className="bg-rose-700 text-white">
            <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-center gap-x-4 gap-y-1 px-4 py-4 text-center">
              <span className="inline-flex items-center gap-2 font-semibold"><PhoneCall className="h-5 w-5" /> Emergency &amp; 24/7 Hotline</span>
              <a href={`tel:${String(org.hotline || org.phone).replace(/[^\d+]/g, "")}`} className="text-lg font-bold hover:underline">
                {fmtPhone(org.hotline || org.phone)}
              </a>
            </div>
          </section>
        </Reveal>
      )}

      {/* About — full-width text, Mission & Vision side by side, then slider */}
      {hasAbout && (
        <CareSection id="about">
          <Reveal className="w-full">
            <CareHeader badge={about.subheading} title={about.heading} desc={about.story} />
            {(about.missionText || about.visionText) && (
              <div className="grid w-full grid-cols-1 gap-5 md:grid-cols-2">
                {about.missionText && (
                  <Card className="w-full rounded-3xl border-teal-100 bg-teal-50/60 p-6 dark:border-teal-900/40 dark:bg-teal-950/20">
                    <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-teal-600 text-white"><Target className="h-6 w-6" /></div>
                    <h3 className="text-lg font-bold">{about.missionTitle}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{about.missionText}</p>
                  </Card>
                )}
                {about.visionText && (
                  <Card className="w-full rounded-3xl border-emerald-100 bg-emerald-50/60 p-6 dark:border-emerald-900/40 dark:bg-emerald-950/20">
                    <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-600 text-white"><Eye className="h-6 w-6" /></div>
                    <h3 className="text-lg font-bold">{about.visionTitle}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{about.visionText}</p>
                  </Card>
                )}
              </div>
            )}
            {about.images.length > 0 && <div className="mt-8 w-full"><AboutSlider images={about.images.slice(0, 10)} /></div>}
          </Reveal>
        </CareSection>
      )}

      {/* Our Medical Services — soft rounded cards */}
      {services.length > 0 && (
        <CareSection id="services" tone="soft">
          <CareHeader badge="Care for everyone" title="Our Medical Services" desc={servicesSec?.body} />
          <div className="grid w-full gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {services.map((s, i) => {
              const Icon = serviceIcon(s);
              const href = s.link ? cmsLink(s.link) : "";
              return (
                <Reveal key={s._id || s.title || i} delay={(i % 3) * 0.07} className="h-full">
                  <HoverLift className="h-full">
                    <Card className="flex h-full flex-col rounded-3xl border-teal-100 p-6 shadow-sm dark:border-teal-900/40">
                      <div className="mb-4 flex items-start justify-between gap-3">
                        <div className={`flex h-14 w-14 items-center justify-center rounded-2xl ${SOFT_TINTS[i % SOFT_TINTS.length]}`}><Icon className="h-7 w-7" /></div>
                        <Badge className="rounded-full border-0 bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300">{s.label || "Healthcare"}</Badge>
                      </div>
                      <h3 className="text-lg font-bold">{s.title}</h3>
                      {s.description && <p className="mt-2 flex-1 text-sm text-muted-foreground line-clamp-4">{s.description}</p>}
                      {href && (
                        <Button asChild variant="outline" className="mt-5 self-start rounded-full border-teal-200 text-teal-700 hover:bg-teal-50">
                          {isExternalHref(href)
                            ? <a href={href}>Learn more <ArrowRight className="h-4 w-4" /></a>
                            : <Link to={href}>Learn more <ArrowRight className="h-4 w-4" /></Link>}
                        </Button>
                      )}
                    </Card>
                  </HoverLift>
                </Reveal>
              );
            })}
          </div>
        </CareSection>
      )}

      {/* Doctor & clinic timetable — live from doctor schedules */}
      <CareSection id="timetable">
        <CareHeader badge="Plan your visit" title="Doctor & Clinic Timetable" desc="Visiting hours of our doctors and clinic days, at a glance." />
        {timetable.length === 0 ? (
          <div className="flex w-full flex-wrap justify-center gap-3">
            {DEFAULT_CLINIC_BADGES.map((b) => (
              <span key={b.label} className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50 px-4 py-2 text-sm font-semibold text-teal-800 dark:border-teal-800 dark:bg-teal-950/30 dark:text-teal-300">
                <b.icon className="h-4 w-4" /> {b.label}
              </span>
            ))}
          </div>
        ) : (
          <>
            <div className="grid w-full gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {timetable.map((d, i) => (
                <Reveal key={d._id || i} delay={(i % 4) * 0.06} className="h-full">
                  <Card className="h-full rounded-3xl border-teal-100 p-5 dark:border-teal-900/40">
                    <div className="mb-3 flex items-center gap-3">
                      {d.photo ? (
                        <img src={d.photo} alt={d.name} className="h-12 w-12 rounded-full border-2 border-teal-200 object-cover" />
                      ) : (
                        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-teal-100 text-teal-700"><Stethoscope className="h-6 w-6" /></div>
                      )}
                      <div className="min-w-0 leading-tight">
                        <div className="truncate font-semibold">{d.name}</div>
                        {d.specialization && <div className="truncate text-xs text-muted-foreground">{d.specialization}</div>}
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      {d.schedule.map((sl, si) => (
                        <div key={si} className="flex items-center gap-2 rounded-xl bg-teal-50 px-3 py-1.5 text-xs font-medium text-teal-900 dark:bg-teal-950/30 dark:text-teal-200">
                          <Clock className="h-3.5 w-3.5 shrink-0" /> {sl.day} {fmtTime(sl.startTime)}–{fmtTime(sl.endTime)}
                        </div>
                      ))}
                    </div>
                  </Card>
                </Reveal>
              ))}
            </div>
            <div className="mt-6 flex w-full flex-wrap justify-center gap-3">
              <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300">
                <BadgeCheck className="h-4 w-4" /> 60 BDT Health Card &amp; Free Medicines
              </span>
            </div>
          </>
        )}
      </CareSection>

      {/* CMS blocks in order: mission, doctors, lab facilities, text, etc. */}
      {contentSections.map((s) => {
        if (s.type === "text") {
          const items = (s.items || []).filter((it) => it && (it.title || it.text || it.label));
          return (
            <CareSection key={s.key || s.title} tone="rose">
              <CareHeader badge={s.subtitle} title={s.title} desc={s.body} />
              {items.length > 0 && (
                <div className="grid w-full gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {items.map((it, i) => (
                    <HoverLift key={i} className="h-full">
                      <Card className="h-full rounded-3xl border-rose-100 p-5 dark:border-rose-900/30">
                        {it.label && <Badge className="mb-2 rounded-full border-0 bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300">{it.label}</Badge>}
                        {it.title && <h3 className="font-semibold">{it.title}</h3>}
                        {it.text && <p className="mt-1 text-sm text-muted-foreground">{it.text}</p>}
                      </Card>
                    </HoverLift>
                  ))}
                </div>
              )}
            </CareSection>
          );
        }
        return (
          <Reveal key={s.key || s.title}>
            <CmsSection section={s} services={[]} courses={[]} doctors={doctors} org={org} money={money} date={date} />
          </Reveal>
        );
      })}

      {/* Fallback doctor directory when the CMS has no "doctors" block yet. */}
      {!hasDoctorsSection && (
        <Reveal>
          <CmsSection
            section={{ key: "doctors-fallback", type: "doctors", title: "Our Doctors", subtitle: "Consult qualified physicians" }}
            doctors={doctors}
            money={money}
          />
        </Reveal>
      )}

      {/* Welfare schemes — live */}
      {schemes.length > 0 && (
        <CareSection id="welfare" tone="soft">
          <CareHeader badge="Healthcare that no one is denied" title="Welfare & Support Schemes" />
          <div className="grid w-full gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {schemes.map((w) => (
              <HoverLift key={w._id} className="h-full">
                <Card className="h-full rounded-3xl border-emerald-100 p-6 dark:border-emerald-900/40">
                  <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-900/30"><ShieldCheck className="h-6 w-6" /></div>
                  <h3 className="font-semibold">{w.name}</h3>
                  {w.description && <p className="mt-1 text-sm text-muted-foreground">{w.description}</p>}
                  {w.percent ? <Badge variant="success" className="mt-3 rounded-full">{w.percent}% discount</Badge> : null}
                </Card>
              </HoverLift>
            ))}
          </div>
        </CareSection>
      )}

      {/* Branch coverage — live */}
      {branches.length > 0 && (
        <CareSection id="branches">
          <CareHeader
            badge="Branch-wise medical services"
            title="Find us near you"
            action={<Button asChild variant="outline" className="rounded-full"><Link to="/site/branches">Branch locator <ArrowRight className="h-4 w-4" /></Link></Button>}
          />
          <div className="grid w-full gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {branches.slice(0, 8).map((b) => (
              <HoverLift key={b._id} className="h-full">
                <Card className="h-full rounded-3xl border-teal-100 p-5 dark:border-teal-900/40">
                  <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-teal-100 text-teal-700"><Building className="h-5 w-5" /></div>
                  <h3 className="font-semibold">{b.name}</h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">{[b.upazila, b.district, b.division].filter(Boolean).join(", ")}</p>
                  {b.phone && <p className="mt-2 flex items-center gap-1 text-xs text-muted-foreground"><Phone className="h-3 w-3" /> {fmtPhone(b.phone)}</p>}
                </Card>
              </HoverLift>
            ))}
          </div>
        </CareSection>
      )}

      {/* Notice Board */}
      <CareSection id="notices" tone="soft">
        <CareHeader badge="Official updates" title="Notice Board" />
        {notices.length === 0 ? (
          <Card className="w-full rounded-3xl p-6 text-center text-sm text-muted-foreground">{t("home.noticesEmpty") || "No notices at the moment."}</Card>
        ) : (
          <div className="w-full space-y-3">
            {notices.map((n) => (
              <Card key={n._id || n.slug} className="flex w-full items-center gap-4 rounded-2xl border-l-4 border-l-teal-500 p-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-teal-100 text-teal-700"><Megaphone className="h-5 w-5" /></div>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{n.title}</p>
                  <span className="text-xs text-muted-foreground">{date(n.publishedAt)}</span>
                </div>
                <Link to={`/site/news/${n.slug}`} className="shrink-0 rounded-full bg-teal-50 px-3 py-1 text-sm font-semibold text-teal-700 hover:bg-teal-100">View</Link>
              </Card>
            ))}
          </div>
        )}
      </CareSection>

      {/* News & Events */}
      {latestNews.length > 0 && (
        <CareSection id="news">
          <CareHeader
            badge="Stay updated"
            title="Latest News & Events"
            action={<Button asChild variant="outline" className="rounded-full"><Link to="/site/news">All news &amp; events <ArrowRight className="h-4 w-4" /></Link></Button>}
          />
          <div className="grid w-full gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {latestNews.map((n, i) => (
              <Reveal key={n._id || n.slug || i} delay={(i % 3) * 0.07} className="h-full">
                <HoverLift className="h-full">
                  <Link to={`/site/news/${n.slug}`} className="block h-full">
                    <Card className="flex h-full flex-col overflow-hidden rounded-3xl border-teal-100 p-0 dark:border-teal-900/40">
                      <div className="group aspect-video overflow-hidden bg-muted">
                        {n.image ? (
                          <img src={n.image} alt={n.title} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-teal-100 to-emerald-50"><Newspaper className="h-10 w-10 text-teal-700" /></div>
                        )}
                      </div>
                      <div className="flex flex-1 flex-col p-5">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <Badge className="rounded-full border-0 bg-teal-100 capitalize text-teal-800">{n.category || "news"}</Badge>
                          <CalendarDays className="h-3.5 w-3.5" /> <span>{date(n.publishedAt)}</span>
                        </div>
                        <h3 className="mt-2 font-semibold line-clamp-2">{n.title}</h3>
                        {n.excerpt && <p className="mt-1 flex-1 text-sm text-muted-foreground line-clamp-3">{n.excerpt}</p>}
                        <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-teal-700 dark:text-teal-400">Read more <ArrowRight className="h-4 w-4" /></span>
                      </div>
                    </Card>
                  </Link>
                </HoverLift>
              </Reveal>
            ))}
          </div>
        </CareSection>
      )}

      {/* Success Stories */}
      {stories.length > 0 && (
        <CareSection id="stories" tone="rose">
          <CareHeader badge="Voices of care" title="Success Stories" />
          <div className="grid w-full gap-5 md:grid-cols-2 lg:grid-cols-3">
            {stories.map((s, i) => (
              <Reveal key={s._id || s.title || i} delay={(i % 3) * 0.07} className="h-full">
                <HoverLift className="h-full">
                  <Card className="flex h-full flex-col rounded-3xl border-rose-100 p-6 dark:border-rose-900/30">
                    <Heart className="mb-3 h-6 w-6 text-rose-400" />
                    <p className="flex-1 whitespace-pre-line text-sm text-muted-foreground line-clamp-6">{s.story}</p>
                    <div className="mt-4 flex items-center gap-3">
                      {s.photo ? (
                        <img src={s.photo} alt={s.personName || s.title} loading="lazy" className="h-12 w-12 rounded-full border-2 border-rose-100 object-cover" />
                      ) : (
                        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600"><HeartPulse className="h-5 w-5" /></div>
                      )}
                      <div className="min-w-0 leading-tight">
                        <div className="truncate text-sm font-semibold">{s.personName || s.title}</div>
                        {s.title && s.personName && <div className="truncate text-xs text-muted-foreground">{s.title}</div>}
                      </div>
                    </div>
                  </Card>
                </HoverLift>
              </Reveal>
            ))}
          </div>
        </CareSection>
      )}

      {/* Gallery — 4-column grid */}
      {gallery.length > 0 && (
        <CareSection id="gallery">
          <CareHeader
            badge="Moments of care"
            title="Gallery"
            action={gallery.length > 8 ? <Button asChild variant="outline" className="rounded-full"><Link to="/site/gallery">View all photos <ArrowRight className="h-4 w-4" /></Link></Button> : null}
          />
          <GalleryGrid items={gallery} limit={8} />
        </CareSection>
      )}

      {/* FAQ accordion */}
      {faqSec && (faqSec.items || []).length > 0 && (
        <CareSection id="faq" tone="soft">
          <CareHeader badge={faqSec.subtitle || "Got questions?"} title={faqSec.title || "Frequently Asked Questions"} desc={faqSec.body} />
          <FaqAccordion items={faqSec.items} theme="medical" />
        </CareSection>
      )}

      {/* Closing call-to-action — CMS-managed, with a safe default. */}
      {(ctaSections.length > 0 ? ctaSections : [DEFAULT_CTA]).map((s) => (
        <Reveal key={s.key || s.title}>
          <CtaBanner section={s} org={org} theme="medical" fallbackLink="/site/apply?type=doctor-appointment&project=medical" eyebrow={s.subtitle || "We are here for you"} />
        </Reveal>
      ))}
    </div>
  );
}

const fmtTime = (t) => {
  if (!t) return "";
  const [h, m] = String(t).split(":");
  let hr = Number(h);
  if (!Number.isFinite(hr)) return t;
  const ap = hr >= 12 ? "PM" : "AM";
  hr = hr % 12 || 12;
  return `${hr}:${String(m || "00").padStart(2, "0")} ${ap}`;
};

const scheduleText = (s) => `${s.day || ""} ${fmtTime(s.startTime)}–${fmtTime(s.endTime)}`.trim();

const fmtTrackDate = (v) => {
  if (!v) return "—";
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
};

const STATUS_META = {
  new: { label: "Pending", cls: "border-amber-200 bg-amber-100 text-amber-800" },
  reviewing: { label: "Pending", cls: "border-amber-200 bg-amber-100 text-amber-800" },
  approved: { label: "Confirmed", cls: "border-emerald-200 bg-emerald-100 text-emerald-800" },
  rejected: { label: "Cancelled", cls: "border-rose-200 bg-rose-100 text-rose-800" },
};
const statusMeta = (status) => STATUS_META[String(status || "").toLowerCase()] || STATUS_META.new;

function TrackInfo({ label, value }) {
  return (
    <div className="rounded-2xl border bg-card p-3">
      <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="font-semibold">{value ?? "—"}</div>
    </div>
  );
}

function TrackAppointmentWidget({ doctors = [] }) {
  const toast = useToast();
  const [value, setValue] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const [doctorList, setDoctorList] = useState(doctors);

  useEffect(() => { setDoctorList(doctors); }, [doctors]);

  // Fallback: if the page's live doctor array is empty, load it once.
  useEffect(() => {
    if (doctors && doctors.length) return;
    let alive = true;
    pub.get("/doctors")
      .then(({ data }) => { if (alive) setDoctorList(data?.items || []); })
      .catch(() => {});
    return () => { alive = false; };
  }, [doctors]);

  const submit = async (e) => {
    e.preventDefault();
    const q = value.trim();
    if (!q) { toast.error("Enter a phone number or appointment ID."); return; }
    setLoading(true);
    setNotFound(false);
    setResult(null);
    try {
      const params = /^[0-9a-fA-F]{24}$/.test(q) ? { appointmentId: q } : { phone: q };
      const { data } = await pub.get("/applications/track", { params });
      setResult(data?.item || null);
    } catch (err) {
      if (err?.response?.status === 404) setNotFound(true);
      else toast.error(err?.response?.data?.message || "Could not track the appointment. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const doctor = result?.doctorId
    ? doctorList.find((d) => String(d._id) === String(result.doctorId))
    : null;
  const meta = statusMeta(result?.status);

  return (
    <section className="border-b bg-gradient-to-b from-rose-50/70 to-teal-50/40 dark:from-rose-950/20 dark:to-teal-950/10">
      <div className="mx-auto w-full max-w-7xl px-4 py-12">
        <div className="mx-auto w-full max-w-3xl">
          <div className="mb-6 text-center">
            <h2 className="inline-flex items-center gap-2 text-2xl font-bold tracking-tight text-rose-700 dark:text-rose-400">
              <Search className="h-5 w-5" /> Track Appointment
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">Enter the phone number you booked with, or your Appointment ID.</p>
          </div>

          <Card className="rounded-3xl p-6">
            <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row">
              <Input value={value} onChange={(e) => setValue(e.target.value)} placeholder="Phone number or Appointment ID" className="flex-1" />
              <Button type="submit" disabled={loading} className="rounded-full bg-rose-600 text-white hover:bg-rose-700">
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                {loading ? "Tracking…" : "Track"}
              </Button>
            </form>

            {notFound && (
              <div className="mt-5 rounded-2xl border border-dashed border-rose-300 bg-rose-50/70 p-4 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950/20 dark:text-rose-300">
                No appointment found for these details. Please check and try again.
              </div>
            )}

            {result && (
              <div className="mt-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-muted/40 p-4">
                  <div>
                    <div className="text-xs uppercase tracking-wide text-muted-foreground">Appointment ID</div>
                    <div className="font-mono font-semibold">{String(result.id || "").slice(-8).toUpperCase() || "—"}</div>
                  </div>
                  <span className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${meta.cls}`}>{meta.label}</span>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <TrackInfo label="Applicant" value={result.name} />
                  <TrackInfo label="Preferred date" value={fmtTrackDate(result.preferredDate)} />
                  {result.serial != null && <TrackInfo label="Serial No." value={result.serial} />}
                </div>

                {result.handledNote && (
                  <div className="rounded-2xl border bg-amber-50/70 p-3 text-sm text-amber-800 dark:bg-amber-950/20 dark:text-amber-300">
                    <span className="font-semibold">Note: </span>{result.handledNote}
                  </div>
                )}

                {doctor ? (
                  <div className="rounded-2xl border border-teal-200 bg-teal-50/60 p-4 dark:border-teal-800 dark:bg-teal-950/20">
                    <div className="flex items-center gap-2 font-semibold text-teal-800 dark:text-teal-300">
                      <Stethoscope className="h-4 w-4" /> {doctor.name}
                    </div>
                    {(doctor.specialization || doctor.qualification) && (
                      <div className="mt-1 text-sm text-muted-foreground">{[doctor.specialization, doctor.qualification].filter(Boolean).join(" · ")}</div>
                    )}
                    {Array.isArray(doctor.schedule) && doctor.schedule.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {doctor.schedule.map((s, i) => (
                          <span key={i} className="rounded-full border bg-background/60 px-2.5 py-0.5 text-xs">{scheduleText(s)}</span>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-dashed p-3 text-sm text-muted-foreground">Doctor schedule will be confirmed by our team.</div>
                )}
              </div>
            )}
          </Card>
        </div>
      </div>
    </section>
  );
}

const DEFAULT_CTA = {
  key: "cta-fallback",
  type: "cta",
  title: "Care when it matters most",
  subtitle: "Book a doctor or verify a health card",
  body: "Book an appointment online, or verify a digital health card instantly.",
  items: [
    { title: "Book Doctor Appointment", link: "/site/apply?type=doctor-appointment&project=medical" },
    { title: "Verify Health Card", link: "/site/verify" },
  ],
};
