import { useEffect, useState } from "react";
import QRCode from "qrcode";

// ---------------------------------------------------------------------------
// PHCP printable cards — A4 patient health card and prescription (Rx).
//
// Each component carries a unique print class plus a self-contained print
// stylesheet (mirroring the training admission form) so ONLY the printable
// node is visible when window.print() runs. Both accept plain data objects (or
// saved DB rows) and degrade gracefully to "—" for any missing field. QR codes
// are generated in useEffect (never during render).
// ---------------------------------------------------------------------------

const dash = (v) => (v === undefined || v === null || v === "" ? "—" : v);

const fmtDate = (v) => {
  if (!v) return "—";
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("en-GB");
};

const ageFromDob = (dob) => {
  if (!dob) return null;
  const b = new Date(dob);
  if (Number.isNaN(b.getTime())) return null;
  const years = Math.floor((Date.now() - b.getTime()) / (365.25 * 24 * 3600 * 1000));
  return years >= 0 ? years : null;
};

const initials = (name) =>
  String(name || "").trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "—";

// Isolate the print node so only it appears on paper (A4, no background chrome).
const printStyles = (cls) => `
  @page { size: A4; margin: 12mm; }
  @media print {
    body * { visibility: hidden }
    .${cls}, .${cls} * { visibility: visible }
    .${cls} { position: absolute; left: 0; top: 0; width: 100%; }
  }
`;

function OrgMark({ org, className = "h-16 w-16" }) {
  if (org?.logoUrl) {
    return <img src={org.logoUrl} alt={org?.name || "logo"} className={`${className} object-contain`} />;
  }
  return (
    <div className={`${className} flex items-center justify-center border border-black text-xs font-bold`}>
      {(org?.shortName || "GB").slice(0, 2)}
    </div>
  );
}

// --- 1. Patient health card ------------------------------------------------

export function PatientHealthCardPrint({ card, patient, org = {} }) {
  const c = card || {};
  const p = patient || {};
  const [qr, setQr] = useState(null);

  useEffect(() => {
    let alive = true;
    const text = c.qrToken
      ? `${window.location.origin}/verify/health-card/${c.qrToken}`
      : `PHCP Patient | ${p.patientNo || ""} | ${p.name || ""}`;
    QRCode.toDataURL(text, { width: 180, margin: 1 })
      .then((url) => { if (alive) setQr(url); })
      .catch(() => { if (alive) setQr(null); });
    return () => { alive = false; };
  }, [c.qrToken, p.patientNo, p.name]);

  return (
    <div className="phcp-health-card">
      <style>{printStyles("phcp-health-card")}</style>
      <div className="phcp-health-card mx-auto w-full bg-white p-8 text-black" style={{ maxWidth: "210mm" }}>
        <div className="mx-auto" style={{ width: "86mm", height: "54mm" }}>
          <div className="flex h-full flex-col overflow-hidden border border-black bg-white">
            {/* HEADER STRIP */}
            <div className="flex items-center gap-2 border-b border-black px-3 py-1.5">
              <OrgMark org={org} className="h-7 w-7" />
              <div className="min-w-0 flex-1 leading-tight">
                <div className="truncate text-[11px] font-bold uppercase">{org?.shortName || "GBSKS"}</div>
                <div className="truncate text-[8px] font-semibold uppercase">Primary Health Care — Health Card</div>
              </div>
            </div>

            {/* BODY */}
            <div className="flex min-h-0 flex-1 gap-3 p-3">
              <div className="flex h-full w-[20mm] shrink-0 items-center justify-center overflow-hidden border border-black">
                {p.photo ? (
                  <img src={p.photo} alt={p.name || "patient"} className="h-full w-full object-cover" />
                ) : (
                  <span className="text-[22px] font-black text-black/40">{initials(p.name)}</span>
                )}
              </div>

              <div className="min-w-0 flex-1 text-[10px] leading-tight">
                <div className="truncate text-[12px] font-bold">{dash(p.name)}</div>
                <div className="mt-1"><span className="font-medium">Patient No:</span> {dash(p.patientNo)}</div>
                {(p.bloodGroup || p.phone) && (
                  <div className="mt-0.5">
                    {p.bloodGroup ? <span className="mr-2"><span className="font-medium">Blood:</span> {p.bloodGroup}</span> : null}
                    {p.phone ? <span><span className="font-medium">Phone:</span> {p.phone}</span> : null}
                  </div>
                )}
                <div className="mt-0.5"><span className="font-medium">Card No:</span> {dash(c.cardNo)}</div>
                <div className="mt-0.5">
                  <span className="font-medium">Issued:</span> {fmtDate(c.issuedAt)} · <span className="font-medium">Expires:</span> {fmtDate(c.expiresAt)}
                </div>
              </div>

              <div className="flex w-[16mm] shrink-0 items-center justify-center">
                {qr ? (
                  <img src={qr} alt="Health card QR" className="h-[16mm] w-[16mm]" />
                ) : (
                  <div className="flex h-[16mm] w-[16mm] items-center justify-center border border-dashed border-black/40 text-[7px] text-black/40">
                    QR
                  </div>
                )}
              </div>
            </div>

            <div className="border-t border-black px-3 py-1 text-center text-[7px] text-black/70">
              This card is the property of {org?.shortName || "GBSKS"} and must be produced on demand.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// --- 2. Prescription (Rx) --------------------------------------------------

const RX_COLUMNS = ["Medicine", "Dose", "Frequency", "Duration", "Qty"];

export function PrescriptionPrint({ prescription, patient, doctor, org = {} }) {
  const rx = prescription || {};
  const p = patient || {};
  const d = doctor || {};
  const items = Array.isArray(rx.items) ? rx.items : [];
  const age = ageFromDob(p.dob);
  const ageText = `${age != null ? `${age} yrs` : "—"}${p.dob ? ` (${fmtDate(p.dob)})` : ""}`;

  return (
    <div className="phcp-prescription">
      <style>{printStyles("phcp-prescription")}</style>
      <div className="phcp-prescription mx-auto w-full bg-white p-8 text-black" style={{ maxWidth: "210mm", minHeight: "260mm" }}>
        {/* HEADER — org mark · titles */}
        <div className="flex items-center gap-4 border-b border-black pb-4">
          <OrgMark org={org} />
          <div className="min-w-0 flex-1 text-center leading-tight">
            <div className="text-[15px] font-bold uppercase">{org?.name || "Primary Health Care Project"}</div>
            <div className="text-[12px] font-semibold uppercase">Primary Health Care — Medical Services</div>
            {org?.address ? <div className="text-[10px]">{org.address}</div> : null}
            {org?.hotline ? <div className="text-[10px]">Hotline: {org.hotline}</div> : null}
          </div>
          <div className="w-16" />
        </div>

        <div className="mt-5 text-center text-[18px] font-bold uppercase underline">Prescription (Rx)</div>

        {/* PATIENT BLOCK */}
        <div className="mt-5 grid grid-cols-2 gap-x-8 gap-y-1 border border-black p-3 text-[13px]">
          <div><span className="font-medium">Name:</span> {dash(p.name)}</div>
          <div><span className="font-medium">Patient No:</span> {dash(p.patientNo)}</div>
          <div><span className="font-medium">Age / DOB:</span> {ageText}</div>
          <div><span className="font-medium">Gender:</span> {dash(p.gender)}</div>
          <div><span className="font-medium">Phone:</span> {dash(p.phone)}</div>
          <div><span className="font-medium">Date:</span> {fmtDate(rx.createdAt)}</div>
        </div>

        {/* DOCTOR BLOCK */}
        <div className="mt-3 grid grid-cols-2 gap-x-8 gap-y-1 text-[13px]">
          <div><span className="font-medium">Doctor:</span> {dash(d.name)}</div>
          <div><span className="font-medium">Qualification:</span> {dash(d.qualification)}</div>
          <div className="col-span-2"><span className="font-medium">Specialization:</span> {dash(d.specialization)}</div>
        </div>

        {/* MEDICINES TABLE */}
        <table className="mt-5 w-full border-collapse text-[13px]">
          <thead>
            <tr>
              {RX_COLUMNS.map((h) => (
                <th key={h} className="border border-black px-2 py-1 text-left font-semibold">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(items.length ? items : [{}]).map((it, i) => (
              <tr key={i}>
                <td className="border border-black px-2 py-1">{dash(it.name)}</td>
                <td className="border border-black px-2 py-1">{dash(it.dose)}</td>
                <td className="border border-black px-2 py-1">{dash(it.frequency)}</td>
                <td className="border border-black px-2 py-1">{dash(it.duration)}</td>
                <td className="border border-black px-2 py-1">{dash(it.qty)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* ADVICE */}
        <div className="mt-5 text-[13px]">
          <div className="font-bold uppercase">Advice</div>
          <div className="mt-1 min-h-[60px] whitespace-pre-wrap border border-black p-3">{rx.advice ? rx.advice : "—"}</div>
        </div>

        {/* FOLLOW-UP */}
        {rx.followUp ? (
          <div className="mt-4 text-[13px]"><span className="font-medium">Follow-up date:</span> {fmtDate(rx.followUp)}</div>
        ) : null}

        {/* SIGNATURE */}
        <div className="mt-16 flex justify-end">
          <div className="w-64 text-center text-[12px]">
            <div className="border-t border-black" />
            <div className="mt-1 font-medium">{dash(d.name)}</div>
            <div>Doctor's signature</div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default PatientHealthCardPrint;
