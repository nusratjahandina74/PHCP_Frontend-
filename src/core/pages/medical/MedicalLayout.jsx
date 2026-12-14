import { Outlet } from "react-router-dom";
import {
  LayoutDashboard, ShieldCheck, Building2, Users, Globe2, Settings,
  Stethoscope, CalendarDays, CalendarClock, Activity, BedDouble, HeartPulse,
  FileText, FlaskConical, Pill, Receipt,
  User,
} from "lucide-react";
import PortalLayout from "../../layouts/PortalLayout.jsx";
import { getCoreUser } from "../../api/coreClient.js";

// ---------------------------------------------------------------------------
// Medical & Healthcare portal shell. Nests every /medical/* screen inside the
// shared PortalLayout with the clinical navigation.
//
// This standalone app is the PHCP project's single unified Super Admin panel:
// the Project Super Admin (gbsksphcp@gmail.com) owns 100% of the project's
// creation/editing — branches, users & roles, the whole clinical programme and
// the PHCP landing-page CMS — all from /medical. There is no separate /core
// console here. The Administration + Website groups are shown to the project
// Super Admin / Medical Admin only.
// ---------------------------------------------------------------------------

export const MEDICAL_NAV_GROUPS = [
  {
    label: "Overview",
    items: [
      { to: "/medical", label: "Dashboard", icon: LayoutDashboard, end: true },
      { to: "/medical/overview", label: "Project Super Admin", icon: ShieldCheck },
    ],
  },
  {
    label: "Administration",
    adminOnly: true,
    items: [
      { to: "/medical/branches", label: "Branches", icon: Building2 },
      { to: "/medical/users", label: "Users & Staff", icon: Users },
    ],
  },
  {
    label: "Clinical",
    items: [
      { to: "/medical/patients", label: "Patients & Cards", icon: Users },
      { to: "/medical/doctors", label: "Doctors", icon: Stethoscope },
      { to: "/medical/doctors?tab=schedules", label: "Schedules", icon: CalendarDays },
      { to: "/medical/appointments", label: "Appointments", icon: CalendarClock },
      { to: "/medical/opd", label: "OPD Visits", icon: Activity },
      { to: "/medical/ipd", label: "IPD & Wards", icon: BedDouble },
      { to: "/medical/vitals", label: "Nurse Vitals", icon: HeartPulse },
      { to: "/medical/prescriptions", label: "Prescriptions", icon: FileText },
      { to: "/medical/lab", label: "Lab Tests", icon: FlaskConical },
      { to: "/medical/pharmacy", label: "Pharmacy", icon: Pill },
      { to: "/medical/billing", label: "Billing & Welfare", icon: Receipt },
    ],
  },
  {
    label: "PHCP Website",
    adminOnly: true,
    items: [
      { to: "/medical/cms?slug=medical", label: "Landing Page CMS", icon: Globe2 },
      { to: "/medical/organization", label: "Logo & Brand", icon: Settings },
    ],
  },
  {
    label: "Account",
    items: [{ to: "/medical/profile", label: "My Profile", icon: User }],
  },
];

export default function MedicalLayout() {
  const user = getCoreUser();
  const role = String(user?.role || "").toLowerCase();
  const isSuper = Boolean(user?.isSuperAdmin) || role === "superadmin";
  const canManage = isSuper || role === "medicaladmin";

  const groups = MEDICAL_NAV_GROUPS
    .filter((g) => !g.adminOnly || canManage)
    .map(({ adminOnly, ...g }) => g);

  return (
    <PortalLayout profilePath="/medical/profile" title="Medical" subtitle="PHCP Project Super Admin" accent="rose" navGroups={groups}>
      <Outlet />
    </PortalLayout>
  );
}
