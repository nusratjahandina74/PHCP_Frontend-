import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Plus, QrCode, ExternalLink, CreditCard, Printer } from "lucide-react";
import { Button } from "../../../components/ui/button";
import { Input } from "../../../components/ui/input";
import {
  Tabs, PageHeader, SectionCard, DataTable, Pagination, SearchBar, FormField, Modal,
  StatusBadge, Select, useToast,
} from "../../components/common.jsx";
import ResourceManager from "../../components/ResourceManager.jsx";
import { PatientHealthCardPrint } from "../../components/PrintCards.jsx";
import { api } from "../../api/crud.js";
import { useOrgConfig } from "../../context/OrgConfigContext.jsx";

const BLOOD = ["A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"];
const GENDER = ["male", "female", "other"];

export default function PatientsPage() {
  const [tab, setTab] = useState("patients");

  return (
    <div>
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: "patients", label: "Patients" },
          { value: "cards", label: "Health Cards" },
        ]}
      />

      {tab === "patients" && <PatientsTab />}

      {tab === "cards" && <HealthCardsTab />}
    </div>
  );
}

// Patients list with a per-row "Print health card" action (opens an A4 print
// preview; the card has no qrToken here so the print component falls back to a
// plain-text QR).
function PatientsTab() {
  const { org } = useOrgConfig();
  const [printPatient, setPrintPatient] = useState(null);

  return (
    <>
      <ResourceManager
        title="Patients"
        subtitle="Register patients and manage their clinical profile"
        itemLabel="patient"
        createLabel="Register patient"
        searchPlaceholder="Search by name, patient no or phone…"
        resource={api.medical.patients}
        filters={[
          { name: "category", label: "All categories", options: ["general", "welfare"] },
          { name: "status", label: "All statuses", options: ["active", "inactive"] },
        ]}
        defaults={{ category: "general", status: "active", gender: "male", isActive: true }}
        extraActions={(row) => (
          <Button variant="ghost" size="icon" title="Print health card" onClick={() => setPrintPatient(row)}>
            <Printer className="h-4 w-4" />
          </Button>
        )}
        fields={[
          { name: "patientNo", label: "Patient no", col: true, placeholder: "Auto if blank" },
          { name: "name", label: "Full name", required: true, col: true },
          { name: "fatherName", label: "Father's name" },
          { name: "motherName", label: "Mother's name" },
          { name: "dob", label: "Date of birth", type: "date" },
          { name: "gender", label: "Gender", type: "select", options: GENDER, col: true },
          { name: "bloodGroup", label: "Blood group", type: "select", options: BLOOD, col: true },
          { name: "phone", label: "Phone", col: true },
          { name: "category", label: "Category", type: "select", options: ["general", "welfare"], col: true },
          { name: "status", label: "Status", type: "select", options: ["active", "inactive"], col: true },
          { name: "healthCardNo", label: "Health card no" },
          { name: "photo", label: "Photo", type: "image" },
          { name: "isActive", label: "Enabled", type: "boolean" },
          { name: "address", label: "Address", type: "textarea", span: "full" },
        ]}
      />

      <Modal
        open={!!printPatient}
        onClose={() => setPrintPatient(null)}
        title="Print health card"
        size="md"
        footer={
          <>
            <Button variant="outline" type="button" onClick={() => setPrintPatient(null)}>Close</Button>
            <Button onClick={() => window.print()}><Printer className="h-4 w-4" /> Print</Button>
          </>
        }
      >
        {printPatient && (
          <PatientHealthCardPrint card={{ cardNo: printPatient.healthCardNo }} patient={printPatient} org={org} />
        )}
      </Modal>
    </>
  );
}

// Health cards: list existing cards and issue a new QR-verifiable card for a
// patient (the token + tamper hash are minted on the server).
function HealthCardsTab() {
  const toast = useToast();
  const { org } = useOrgConfig();
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({ page: 1, pages: 1, total: 0 });
  const [page, setPage] = useState(1);
  const [tick, setTick] = useState(0);
  const [loading, setLoading] = useState(true);
  const [patients, setPatients] = useState([]);
  const [issueOpen, setIssueOpen] = useState(false);
  const [form, setForm] = useState({ patientId: "", expiresAt: "" });
  const [saving, setSaving] = useState(false);
  const [qr, setQr] = useState(null);
  const [printRow, setPrintRow] = useState(null);

  useEffect(() => {
    api.medical.patients.list({ limit: 200 }).then((r) => setPatients(r.items || [])).catch(() => {});
  }, []);

  const load = () => {
    setLoading(true);
    api.medical.healthCards.list({ page })
      .then((res) => {
        setRows(res.items || []);
        setMeta({ page: res.page || 1, pages: res.pages || 1, total: res.total || 0 });
      })
      .catch(() => toast.error("Could not load health cards."))
      .finally(() => setLoading(false));
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(load, [page, tick]);

  const issue = async (e) => {
    e.preventDefault();
    if (!form.patientId) { toast.error("Select a patient."); return; }
    setSaving(true);
    try {
      const res = await api.medical.healthCards.create({
        patientId: form.patientId,
        expiresAt: form.expiresAt || undefined,
      });
      toast.success("Health card issued.");
      setIssueOpen(false);
      setForm({ patientId: "", expiresAt: "" });
      setTick((t) => t + 1);
      if (res?.item?.qrToken) showQr(res.item);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not issue the card.");
    } finally {
      setSaving(false);
    }
  };

  const showQr = async (card) => {
    const url = `${window.location.origin}/verify/health-card/${card.qrToken}`;
    try {
      const dataUrl = await QRCode.toDataURL(url, { width: 240, margin: 1 });
      setQr({ card, url, dataUrl });
    } catch {
      setQr({ card, url, dataUrl: null });
    }
  };

  const columns = [
    { key: "cardNo", header: "Card no", render: (r) => <span className="font-mono text-xs">{r.cardNo}</span> },
    { key: "patient", header: "Patient", render: (r) => patients.find((p) => p._id === r.patientId)?.name || r.patientId },
    { key: "issuedAt", header: "Issued", render: (r) => (r.issuedAt ? new Date(r.issuedAt).toLocaleDateString("en-GB") : "—") },
    { key: "expiresAt", header: "Expires", render: (r) => (r.expiresAt ? new Date(r.expiresAt).toLocaleDateString("en-GB") : "—") },
    { key: "status", header: "Status", render: (r) => <StatusBadge status={r.status} /> },
    { key: "actions", header: "", className: "text-right", render: (r) => (
      <div className="flex justify-end gap-1">
        <Button variant="ghost" size="sm" onClick={() => showQr(r)}><QrCode className="h-4 w-4" /> QR</Button>
        <Button variant="ghost" size="sm" title="Print card" onClick={() => setPrintRow(r)}><Printer className="h-4 w-4" /> Print card</Button>
      </div>
    ) },
  ];

  return (
    <div>
      <PageHeader
        title="Health Cards"
        subtitle="Issue QR-verifiable digital health cards"
        actions={<Button onClick={() => setIssueOpen(true)}><Plus className="h-4 w-4" /> Issue card</Button>}
      />
      <SectionCard bodyClassName="p-0">
        <div className="p-4">
          <DataTable columns={columns} rows={rows} loading={loading} />
          <Pagination page={meta.page} pages={meta.pages} total={meta.total} onPage={setPage} />
        </div>
      </SectionCard>

      <Modal
        open={issueOpen}
        onClose={() => setIssueOpen(false)}
        title="Issue health card"
        size="md"
        footer={
          <>
            <Button variant="outline" type="button" onClick={() => setIssueOpen(false)}>Cancel</Button>
            <Button onClick={issue} disabled={saving}>{saving ? "Issuing…" : "Issue"}</Button>
          </>
        }
      >
        <form onSubmit={issue} className="space-y-4">
          <FormField label="Patient" required>
            <Select value={form.patientId} onChange={(e) => setForm({ ...form, patientId: e.target.value })}>
              <option value="">— Select patient —</option>
              {patients.map((p) => <option key={p._id} value={p._id}>{p.name} {p.patientNo ? `(${p.patientNo})` : ""}</option>)}
            </Select>
          </FormField>
          <FormField label="Expires on" hint="Optional — leave blank for a non-expiring card">
            <Input type="date" value={form.expiresAt} onChange={(e) => setForm({ ...form, expiresAt: e.target.value })} />
          </FormField>
        </form>
      </Modal>

      <Modal open={!!qr} onClose={() => setQr(null)} title="Health card QR" size="sm">
        {qr && (
          <div className="text-center space-y-3">
            <div className="flex items-center justify-center gap-2">
              <CreditCard className="h-6 w-6 text-rose-600" />
              <span className="font-semibold">{qr.card?.cardNo}</span>
            </div>
            {qr.dataUrl ? <img src={qr.dataUrl} alt="Health card QR" className="mx-auto rounded-lg border" /> : <p className="text-sm text-muted-foreground">QR image unavailable.</p>}
            <Input readOnly value={qr.url} onFocus={(e) => e.target.select()} />
            <a href={qr.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm text-primary hover:underline">
              <ExternalLink className="h-3.5 w-3.5" /> Open verification page
            </a>
          </div>
        )}
      </Modal>

      <Modal
        open={!!printRow}
        onClose={() => setPrintRow(null)}
        title="Print health card"
        size="md"
        footer={
          <>
            <Button variant="outline" type="button" onClick={() => setPrintRow(null)}>Close</Button>
            <Button onClick={() => window.print()}><Printer className="h-4 w-4" /> Print</Button>
          </>
        }
      >
        {printRow && (
          <PatientHealthCardPrint
            card={printRow}
            patient={patients.find((p) => String(p._id) === String(printRow.patientId))}
            org={org}
          />
        )}
      </Modal>
    </div>
  );
}
