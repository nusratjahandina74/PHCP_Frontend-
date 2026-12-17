import { useEffect, useState } from "react";
import { Phone, Mail, MapPin, Send, CheckCircle2, Navigation } from "lucide-react";
import { Button } from "../../../components/ui/button";
import { Card } from "../../../components/ui/card";
import { Input } from "../../../components/ui/input";
import { Loading, FormField, Select, Textarea, useToast } from "../../components/common.jsx";
import pub from "../../api/publicApi.js";
import { useOrgConfig } from "../../context/OrgConfigContext.jsx";

// ---------------------------------------------------------------------------
// Contact page — org contact details + a public message form.
// ---------------------------------------------------------------------------

const empty = { name: "", email: "", phone: "", subject: "", message: "", branchId: "" };

// ---------------------------------------------------------------------------
// Google Maps. A saved map URL (org.mapLink / mapUrl / googleMapUrl) is usually an
// EMBED url: it is kept for the <iframe>, but opening it in a new tab shows "The
// Google Maps Embed API must be used in an iframe". So every clickable Location /
// Directions link is a normal https://www.google.com/maps/search/?api=1&query=…
// URL built from the organization name + address.
// ---------------------------------------------------------------------------
const savedMapUrl = (org) => String(org.mapLink || org.mapUrl || org.googleMapUrl || "").trim();
const mapQuery = (org) => [org.name || org.shortName, org.address].filter(Boolean).join(", ").trim();
const isEmbedMapUrl = (u) => /google\.[a-z.]+\/maps\/embed/i.test(u) || /[?&]output=embed/i.test(u) || /[?&]pb=/i.test(u);
const isBareGoogleUrl = (u) => { try { const x = new URL(u); return /(^|\.)google\.[a-z.]+$/i.test(x.hostname) && !/^\/maps/i.test(x.pathname); } catch { return false; } };
const mapsDirectionsUrl = (org) => {
  const saved = savedMapUrl(org);
  const q = mapQuery(org);
  const fromQuery = q ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}` : "";
  if (saved) {
    const url = /^https?:\/\//i.test(saved) ? saved : `https://${saved}`;
    if (!isEmbedMapUrl(url) && !isBareGoogleUrl(url)) return url;
    if (fromQuery) return fromQuery;
    try { const p = new URL(url).searchParams.get("q"); if (p) return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p)}`; } catch { /* ignore */ }
    return "https://www.google.com/maps";
  }
  return fromQuery;
};
// <iframe> source: the saved embed URL when there is one, otherwise a keyless embed of the address.
const mapEmbedSrc = (org) => {
  const saved = savedMapUrl(org);
  if (saved) {
    const url = /^https?:\/\//i.test(saved) ? saved : `https://${saved}`;
    if (isEmbedMapUrl(url)) return url;
  }
  const q = mapQuery(org);
  return q ? `https://www.google.com/maps?q=${encodeURIComponent(q)}&output=embed` : "";
};

export default function ContactPage() {
  const { org, phone: fmtPhone } = useOrgConfig();
  const toast = useToast();
  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(empty);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    pub.get("/branches")
      .then(({ data }) => setBranches(data.items || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    if (!form.name || !form.message) { toast.error("Name and message are required."); return; }
    setSaving(true);
    try {
      const { data } = await pub.post("/contact", { ...form, branchId: form.branchId || null });
      setDone(true);
      setForm(empty);
      toast.success(data?.message || "Message sent.");
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not send the message. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Loading label="Loading contact details…" />;

  const mapHref = mapsDirectionsUrl(org);
  const mapEmbed = mapEmbedSrc(org);

  return (
    <div className="mx-auto max-w-7xl px-4 py-12">
      <div className="mb-8">
        <h1 className="text-3xl font-bold brand-heading">Contact Us</h1>
        <p className="text-muted-foreground mt-1">We'd love to hear from you — reach us or drop a message below.</p>
      </div>

      {mapEmbed && (
        <Card className="mb-10 overflow-hidden p-0">
          <iframe
            title={`${org.name || "Our"} location map`}
            src={mapEmbed}
            className="h-72 w-full border-0 bg-muted"
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            allowFullScreen
          />
        </Card>
      )}

      <div className="grid lg:grid-cols-3 gap-8">
        <div className="space-y-4">
          <Card className="p-5">
            <h3 className="font-semibold mb-3">{org.name}</h3>
            <ul className="space-y-3 text-sm text-muted-foreground">
              {org.address && <li className="flex items-start gap-2"><MapPin className="h-4 w-4 mt-0.5 shrink-0" /> {org.address}</li>}
              {org.phone && <li className="flex items-center gap-2"><Phone className="h-4 w-4" /> {fmtPhone(org.phone)}</li>}
              {org.email && <li className="flex items-center gap-2"><Mail className="h-4 w-4" /> {org.email}</li>}
              {mapHref && (
                <li>
                  <a href={mapHref} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 font-medium text-emerald-700 dark:text-emerald-400 hover:underline">
                    <Navigation className="h-4 w-4" /> Open in Google Maps
                  </a>
                </li>
              )}
            </ul>
          </Card>
          <Card className="p-5">
            <h3 className="font-semibold mb-2">Branches</h3>
            <p className="text-sm text-muted-foreground">Prefer to visit in person? Use our branch locator to find the office nearest to you.</p>
            <Button asChild variant="outline" size="sm" className="mt-3"><a href="/site/branches">Find a branch</a></Button>
          </Card>
        </div>

        <div className="lg:col-span-2">
          <Card className="p-6">
            {done ? (
              <div className="text-center py-10">
                <div className="h-14 w-14 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto mb-4">
                  <CheckCircle2 className="h-7 w-7" />
                </div>
                <h2 className="text-xl font-semibold">Message received</h2>
                <p className="text-muted-foreground mt-1">Thank you for reaching out. Our team will get back to you soon.</p>
                <Button variant="outline" className="mt-5" onClick={() => setDone(false)}>Send another message</Button>
              </div>
            ) : (
              <form onSubmit={submit} className="space-y-4">
                <div className="grid sm:grid-cols-2 gap-4">
                  <FormField label="Name" required><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Your name" /></FormField>
                  <FormField label="Phone"><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="01XXXXXXXXX" /></FormField>
                </div>
                <div className="grid sm:grid-cols-2 gap-4">
                  <FormField label="Email"><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" /></FormField>
                  <FormField label="Branch (optional)">
                    <Select value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })}>
                      <option value="">Select a branch</option>
                      {branches.map((b) => <option key={b._id} value={b._id}>{b.name}</option>)}
                    </Select>
                  </FormField>
                </div>
                <FormField label="Subject"><Input value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} placeholder="How can we help?" /></FormField>
                <FormField label="Message" required><Textarea rows={5} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} placeholder="Write your message…" /></FormField>
                <Button type="submit" disabled={saving}><Send className="h-4 w-4" /> {saving ? "Sending…" : "Send message"}</Button>
              </form>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
