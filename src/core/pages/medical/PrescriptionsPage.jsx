import { useState } from "react";
import { Printer } from "lucide-react";
import { Button } from "../../../components/ui/button";
import ResourceManager from "../../components/ResourceManager.jsx";
import { Modal, useToast } from "../../components/common.jsx";
import { PrescriptionPrint } from "../../components/PrintCards.jsx";
import { useOrgConfig } from "../../context/OrgConfigContext.jsx";
import { api } from "../../api/crud.js";

const STATUS = ["active", "dispensed", "completed", "cancelled"];

// Digital prescription (Rx). Line items are embedded medicine rows — entered
// here as a small JSON array so any number of medicines can be prescribed
// without hard-coding a fixed number of fields. A per-row "Print Rx" action
// loads the patient & doctor then opens an A4 prescription preview.
export default function PrescriptionsPage() {
  const toast = useToast();
  const { org } = useOrgConfig();
  const [rx, setRx] = useState(null);

  const printRx = async (row) => {
    try {
      const [patient, doctor] = await Promise.all([
        row.patientId ? api.medical.patients.get(row.patientId) : null,
        row.doctorId ? api.medical.doctors.get(row.doctorId) : null,
      ].map((p) => (p ? p.catch(() => null) : Promise.resolve(null))));
      setRx({ prescription: row, patient: patient?.item ?? patient, doctor: doctor?.item ?? doctor });
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not load prescription details.");
    }
  };

  return (
    <>
      <ResourceManager
        title="Prescriptions"
        subtitle="Digital prescriptions (Rx) issued by doctors"
        itemLabel="prescription"
        createLabel="Write prescription"
        searchPlaceholder="Search prescriptions…"
        resource={api.medical.prescriptions}
        filters={[{ name: "status", label: "All statuses", options: STATUS }]}
        defaults={{ status: "active", isActive: true }}
        extraActions={(row) => (
          <Button variant="ghost" size="icon" title="Print Rx" onClick={() => printRx(row)}>
            <Printer className="h-4 w-4" />
          </Button>
        )}
        fields={[
          { name: "patientId", label: "Patient", type: "ref", required: true, col: true, optionLabel: "name", load: () => api.medical.patients.list({ limit: 200 }) },
          { name: "doctorId", label: "Doctor", type: "ref", col: true, optionLabel: "name", load: () => api.medical.doctors.list({ limit: 200 }) },
          { name: "visitId", label: "OPD visit", type: "ref", col: true, optionLabel: "diagnosis", load: () => api.medical.opdVisits.list({ limit: 200 }) },
          { name: "admissionId", label: "IPD admission", type: "ref", optionLabel: "diagnosis", load: () => api.medical.ipdAdmissions.list({ limit: 200 }) },
          { name: "followUp", label: "Follow-up date", type: "date" },
          { name: "status", label: "Status", type: "select", options: STATUS, col: true },
          { name: "items", label: "Medicines (JSON array)", type: "json", span: "full", placeholder: '[ { "name": "Napa", "dose": "1 tablet", "frequency": "3 times/day", "duration": "5 days", "qty": 15 } ]' },
          { name: "advice", label: "Advice", type: "textarea", span: "full" },
          { name: "isActive", label: "Active", type: "boolean" },
        ]}
      />

      <Modal
        open={!!rx}
        onClose={() => setRx(null)}
        title="Prescription"
        size="xl"
        footer={
          <>
            <Button variant="outline" type="button" onClick={() => setRx(null)}>Close</Button>
            <Button onClick={() => window.print()}><Printer className="h-4 w-4" /> Print</Button>
          </>
        }
      >
        {rx && <PrescriptionPrint prescription={rx.prescription} patient={rx.patient} doctor={rx.doctor} org={org} />}
      </Modal>
    </>
  );
}
