import { useEffect, useMemo, useState } from "react";
import {
  Stethoscope, ShieldCheck, Heart, FlaskConical, Building, Phone, PhoneCall, Search, Loader2,
} from "lucide-react";
import { Card } from "../../../components/ui/card";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { Input } from "../../../components/ui/input";
import { useToast } from "../../components/common.jsx";
import { Section, CmsSection, HeroSlider, Reveal, CountUp, HoverLift, HomeSkeleton } from "./HomePage.jsx";
import pub from "../../api/publicApi.js";
import { useOrgConfig } from "../../context/OrgConfigContext.jsx";
import { useLang } from "../../context/LanguageContext.jsx";

// ---------------------------------------------------------------------------
// Primary Health Care landing page — /site/medical.
// The hero, every section (Our healthcare mission, branch-wise services, doctor
// schedules, lab facilities, welfare discounts, CTA…) and the live doctor /
// welfare / branch data come from the CMS page "medical" plus the public API,
// so the Super Admin edits everything from the Website CMS — zero hard-coding.
// Sections render in the exact order defined in the CMS.
// ---------------------------------------------------------------------------

const DEFAULT_HERO = {
  heading: "Primary Health Care Project",
  subheading:
    "Affordable OPD & IPD care, diagnostics, pharmacy and welfare discount schemes — delivered with dignity across every branch.",
};

export default function MedicalLandingPage() {
  const { money, org, phone: fmtPhone } = useOrgConfig();
  const { t } = useLang();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [timedOut, setTimedOut] = useState(false);

  // 3-second cold-start guard: show the shimmer skeleton only briefly, then
  // render the full landing page with default content and hydrate with live CMS
  // data as soon as the (possibly cold-starting) backend responds.
  useEffect(() => {
    const id = setTimeout(() => setTimedOut(true), 3000);
    return () => clearTimeout(id);
  }, []);

  useEffect(() => {
    let alive = true;
    Promise.all([
      pub.get("/pages/medical").catch(() => ({ data: {} })),
      pub.get("/doctors").catch(() => ({ data: { items: [] } })),
      pub.get("/welfare-schemes").catch(() => ({ data: { items: [] } })),
      pub.get("/services", { params: { project: "medical" } }).catch(() => ({ data: { items: [] } })),
      pub.get("/branches", { params: { project: "medical" } }).catch(() => ({ data: { items: [] } })),
      pub.get("/projects").catch(() => ({ data: { items: [] } })),
    ])
      .then(([page, doctors, schemes, services, branches, projects]) => {
        if (!alive) return;
        setData({
          page: page.data?.page || null,
          doctors: doctors.data?.items || [],
          schemes: schemes.data?.items || [],
          services: services.data?.items || [],
          branches: branches.data?.items || [],
          project: (projects.data?.items || []).find((p) => p.key === "medical") || null,
        });
      })
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, []);

  const sections = useMemo(
    () => [...(data?.page?.sections || [])].filter((s) => s.isActive !== false).sort((a, b) => (a.order || 0) - (b.order || 0)),
    [data],
  );

  if (loading && !timedOut) return <HomeSkeleton />;

  const hero = data?.page?.hero || {};
  const doctors = data?.doctors || [];
  const schemes = data?.schemes || [];
  const services = data?.services || [];
  const branches = data?.branches || [];
  const hasDoctorsSection = sections.some((s) => s.type === "doctors");
  const contentSections = sections.filter((s) => s.type !== "cta");
  const ctaSections = sections.filter((s) => s.type === "cta");

  // Hero slides: prefer the CMS slider, else fall back to the single hero
  // fields so the banner always renders with a working appointment CTA.
  const cmsSlides = (hero.slides || []).filter((s) => s && (s.image || s.heading || s.subheading));
  const slides = cmsSlides.length
    ? cmsSlides
    : [{
        image: hero.image,
        heading: hero.heading || data?.page?.title || DEFAULT_HERO.heading,
        subheading: hero.subheading || data?.project?.description || DEFAULT_HERO.subheading,
        ctaLabel: hero.ctaLabel || "Book Doctor Appointment",
        ctaLink: hero.ctaLink || "/site/apply?type=doctor-appointment&project=medical",
      }];

  return (
    <div>
      {/* Hero — animated CMS-driven slider (auto-rotating, cross-fade). */}
      <HeroSlider slides={slides} org={org} page={data?.page} t={t} />

      {/* Animated stat strip */}
      <section className="border-b bg-muted/40">
        <div className="mx-auto max-w-7xl px-4 py-10">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {[
              { icon: Stethoscope, label: "Registered doctors", value: doctors.length, count: true },
              { icon: Building, label: "Service branches", value: branches.length, count: true },
              { icon: FlaskConical, label: "Lab & diagnostics", value: "On-site" },
              { icon: Heart, label: "Welfare support", value: schemes.length ? `${schemes.length} schemes` : "Yes" },
            ].map((s, i) => (
              <Reveal key={s.label} delay={i * 0.07}>
                <HoverLift>
                  <Card className="p-5">
                    <s.icon className="h-6 w-6 mb-2 text-rose-600 dark:text-rose-400" />
                    <div className="text-2xl font-extrabold">
                      {s.count ? <CountUp value={s.value} /> : s.value}
                    </div>
                    <div className="text-sm text-muted-foreground mt-0.5">{s.label}</div>
                  </Card>
                </HoverLift>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Track Appointment — public lookup by phone or appointment ID. */}
      <Reveal>
        <TrackAppointmentWidget doctors={doctors} org={org} />
      </Reveal>

      {/* Emergency hotline — prominent, always-visible call bar. Number comes
          from the CMS organization profile (org.hotline / org.phone). */}
      {(org.hotline || org.phone) && (
        <Reveal>
          <section className="bg-rose-700 text-white">
            <div className="mx-auto max-w-7xl px-4 py-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-center">
              <span className="inline-flex items-center gap-2 font-semibold">
                <PhoneCall className="h-5 w-5" /> Emergency &amp; 24/7 Hotline
              </span>
              <a
                href={`tel:${String(org.hotline || org.phone).replace(/[^\d+]/g, "")}`}
                className="text-lg font-bold hover:underline"
              >
                {fmtPhone(org.hotline || org.phone)}
              </a>
            </div>
          </section>
        </Reveal>
      )}

      {/* Editable CMS blocks in order: Our healthcare mission, branch-wise
          services, live Doctors, doctor schedules & lab facilities, welfare. */}
      {contentSections.map((s) => (
        <Reveal key={s.key || s.title}>
          <CmsSection section={s} services={services} courses={[]} doctors={doctors} money={money} />
        </Reveal>
      ))}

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
        <Reveal>
          <Section title="Welfare & Support Schemes" subtitle="Healthcare that no one is denied">
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {schemes.map((w) => (
                <HoverLift key={w._id} className="h-full">
                  <Card className="p-5 h-full">
                    <ShieldCheck className="h-6 w-6 text-emerald-600 mb-3" />
                    <h3 className="font-semibold">{w.name}</h3>
                    {w.description && <p className="text-sm text-muted-foreground mt-1">{w.description}</p>}
                    {w.percent ? <Badge variant="success" className="mt-3">{w.percent}% discount</Badge> : null}
                  </Card>
                </HoverLift>
              ))}
            </div>
          </Section>
        </Reveal>
      )}

      {/* Branch coverage — live */}
      {branches.length > 0 && (
        <Reveal>
          <Section title="Find us near you" subtitle="Branch-wise medical services" muted action={{ to: "/site/branches", label: "Branch locator" }}>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {branches.slice(0, 8).map((b) => (
                <HoverLift key={b._id} className="h-full">
                  <Card className="p-4 h-full">
                    <Building className="h-5 w-5 text-rose-700 dark:text-rose-400 mb-2" />
                    <h3 className="font-medium">{b.name}</h3>
                    <p className="text-xs text-muted-foreground mt-0.5">{[b.upazila, b.district, b.division].filter(Boolean).join(", ")}</p>
                    {b.phone && <p className="text-xs mt-2 flex items-center gap-1 text-muted-foreground"><Phone className="h-3 w-3" /> {fmtPhone(b.phone)}</p>}
                  </Card>
                </HoverLift>
              ))}
            </div>
          </Section>
        </Reveal>
      )}

      {/* Closing call-to-action — CMS-managed, with a safe default. */}
      {(ctaSections.length > 0 ? ctaSections : [DEFAULT_CTA]).map((s) => (
        <Reveal key={s.key || s.title}>
          <CmsSection section={s} />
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
    <div className="rounded-lg border bg-card p-3">
      <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="font-semibold">{value ?? "—"}</div>
    </div>
  );
}

function TrackAppointmentWidget({ doctors = [], org }) {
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
      <div className="mx-auto max-w-7xl px-4 py-12">
        <div className="mx-auto max-w-3xl">
          <div className="mb-6 text-center">
            <h2 className="inline-flex items-center gap-2 text-2xl font-bold tracking-tight text-rose-700 dark:text-rose-400">
              <Search className="h-5 w-5" /> Track Appointment
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">Enter the phone number you booked with, or your Appointment ID.</p>
          </div>

          <Card className="p-6">
            <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row">
              <Input
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder="Phone number or Appointment ID"
                className="flex-1"
              />
              <Button type="submit" disabled={loading} className="bg-rose-600 text-white hover:bg-rose-700">
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                {loading ? "Tracking…" : "Track"}
              </Button>
            </form>

            {notFound && (
              <div className="mt-5 rounded-lg border border-dashed border-rose-300 bg-rose-50/70 p-4 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950/20 dark:text-rose-300">
                No appointment found for these details. Please check and try again.
              </div>
            )}

            {result && (
              <div className="mt-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/40 p-4">
                  <div>
                    <div className="text-xs uppercase tracking-wide text-muted-foreground">Appointment ID</div>
                    <div className="font-mono font-semibold">{String(result.id || "").slice(-8).toUpperCase() || "—"}</div>
                  </div>
                  <span className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${meta.cls}`}>
                    {meta.label}
                  </span>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <TrackInfo label="Applicant" value={result.name} />
                  <TrackInfo label="Preferred date" value={fmtTrackDate(result.preferredDate)} />
                  {result.serial != null && <TrackInfo label="Serial No." value={result.serial} />}
                </div>

                {result.handledNote && (
                  <div className="rounded-lg border bg-amber-50/70 p-3 text-sm text-amber-800 dark:bg-amber-950/20 dark:text-amber-300">
                    <span className="font-semibold">Note: </span>{result.handledNote}
                  </div>
                )}

                {doctor ? (
                  <div className="rounded-lg border border-teal-200 bg-teal-50/60 p-4 dark:border-teal-800 dark:bg-teal-950/20">
                    <div className="flex items-center gap-2 font-semibold text-teal-800 dark:text-teal-300">
                      <Stethoscope className="h-4 w-4" /> {doctor.name}
                    </div>
                    {(doctor.specialization || doctor.qualification) && (
                      <div className="mt-1 text-sm text-muted-foreground">
                        {[doctor.specialization, doctor.qualification].filter(Boolean).join(" · ")}
                      </div>
                    )}
                    {Array.isArray(doctor.schedule) && doctor.schedule.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {doctor.schedule.map((s, i) => (
                          <span key={i} className="rounded-md border bg-background/60 px-2 py-0.5 text-xs">{scheduleText(s)}</span>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
                    Doctor schedule will be confirmed by our team.
                  </div>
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
