import { useEffect, useMemo, useState } from "react";
import { Plus, Pencil, Trash2, KeyRound, UserCog } from "lucide-react";
import { Button } from "../../../components/ui/button";
import { Input } from "../../../components/ui/input";
import {
  PageHeader, SectionCard, DataTable, Pagination, SearchBar, FormField, Modal,
  StatusBadge, Select, useToast,
} from "../../components/common.jsx";
import { api } from "../../api/crud.js";
import { useOrgConfig } from "../../context/OrgConfigContext.jsx";
import { getCoreUser } from "../../api/coreClient.js";

// ---------------------------------------------------------------------------
// PHCP-only Users & Staff. Strictly scoped to the medical project: only
// medical roles (Medical Admin / Doctor / Nurse / Pharmacist / Lab Technician /
// Receptionist / Patient) and medical-enabled branches are shown. superadmin,
// school, training and core accounts are never listed nor assignable here.
//
// The Super Admin role is intentionally NOT selectable — the platform has
// exactly one Super Admin (created by the seed script) and new superadmin
// accounts can be neither created nor assigned (enforced server-side too).
// ---------------------------------------------------------------------------

const empty = { name: "", email: "", phone: "", role: "", project: "medical", branchId: "", password: "" };

const MEDICAL_PROJECT = "medical";
// Every role the PHCP console may show or assign.
const MEDICAL_ROLE_KEYS = ["medicaladmin", "doctor", "nurse", "pharmacist", "labtechnician", "receptionist", "patient"];

// Branch dropdown guard: the Head Office and any non-medical branch are never
// listed, so only real PHCP medical branches can be chosen or filtered by.
const isMedicalBranch = (b) => {
  const t = String(b?.type || "").toLowerCase();
  const projects = b?.enabledProjects || [];
  return t !== "head-office" && t !== "head_office" && b?.code !== "HEAD" && projects.includes(MEDICAL_PROJECT);
};

// Bucket each assignable role into a clear, medical-only dropdown group.
const ROLE_GROUP = {
  medicaladmin: "Medical Admin",
  doctor: "Medical Staff",
  nurse: "Medical Staff",
  pharmacist: "Medical Staff",
  labtechnician: "Medical Staff",
  receptionist: "Medical Staff",
  patient: "Medical Staff",
};
const GROUP_ORDER = ["Medical Admin", "Medical Staff", "Other"];
const ROLE_GROUP_ORDER = (key) => GROUP_ORDER.indexOf(ROLE_GROUP[key] || "Other");

export default function IdentitiesPage() {
  const { phone: fmtPhone, date } = useOrgConfig();
  const toast = useToast();
  const me = getCoreUser();
  const isSuper = Boolean(me?.isSuperAdmin) || String(me?.role).toLowerCase() === "superadmin";

  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({ page: 1, pages: 1, total: 0 });
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [locationId, setLocationId] = useState("");
  const [loading, setLoading] = useState(true);
  const [roles, setRoles] = useState([]);
  const [branches, setBranches] = useState([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(empty);
  const [saving, setSaving] = useState(false);
  const [tempPassword, setTempPassword] = useState(null);

  // Only medical-enabled branches can be picked (as a filter or on a user).
  const locations = useMemo(
    () => branches.map((b) => ({ id: String(b._id), name: b.name })),
    [branches],
  );

  const selectedLocation = useMemo(
    () => locations.find((l) => l.id === locationId),
    [locations, locationId],
  );

  // Never offer the reserved Super Admin role; keep only medical roles.
  const assignableRoles = useMemo(
    () => roles.filter((r) => r.key !== "superadmin" && (MEDICAL_ROLE_KEYS.includes(r.key) || r.project === MEDICAL_PROJECT)),
    [roles],
  );

  const groupedRoles = useMemo(() => {
    const map = {};
    assignableRoles.forEach((r) => {
      const g = ROLE_GROUP[r.key] || "Other";
      (map[g] ||= []).push(r);
    });
    return GROUP_ORDER
      .filter((g) => map[g]?.length)
      .map((g) => ({ group: g, items: map[g].sort((a, b) => ROLE_GROUP_ORDER(a.key) - ROLE_GROUP_ORDER(b.key)) }));
  }, [assignableRoles]);

  const load = () => {
    setLoading(true);
    // project=medical hides every school / training / core / superadmin account.
    api.identities.list({
      page, limit: 10, q: q || undefined, role: roleFilter || undefined,
      project: MEDICAL_PROJECT,
      branchId: selectedLocation?.id || undefined,
    })
      .then((res) => {
        setRows(res.items || []);
        setMeta({ page: res.page || 1, pages: res.pages || 1, total: res.total || 0 });
      })
      .catch(() => toast.error("Could not load users."))
      .finally(() => setLoading(false));
  };

  useEffect(load, [page, roleFilter, locationId]);
  useEffect(() => {
    api.roles.list({ project: MEDICAL_PROJECT, limit: 200 }).then((res) => setRoles(res.items || [])).catch(() => {});
    api.branches.list({ project: MEDICAL_PROJECT, limit: 200 })
      .then((res) => setBranches((res.items || []).filter(isMedicalBranch)))
      .catch(() => {});
  }, []);

  const branchName = (id) => locations.find((l) => l.id === String(id))?.name || "—";
  const roleLabel = (key) => roles.find((r) => r.key === key)?.label || key;
  const selectedRole = useMemo(() => roles.find((r) => r.key === form.role), [roles, form.role]);

  const openCreate = () => { setEditing(null); setForm(empty); setTempPassword(null); setOpen(true); };
  const openEdit = (row) => {
    setEditing(row);
    setTempPassword(null);
    setForm({
      name: row.name || "", email: row.email || "", phone: row.phone || "",
      role: row.role || "", project: MEDICAL_PROJECT, branchId: row.branchId || "", password: "",
    });
    setOpen(true);
  };

  const save = async (e) => {
    e.preventDefault();
    if (!editing && (!form.name || !form.email || !form.role)) { toast.error("Name, email and role are required."); return; }
    setSaving(true);
    try {
      if (editing) {
        const payload = { name: form.name, phone: form.phone };
        if (isSuper) { payload.role = form.role; payload.project = MEDICAL_PROJECT; payload.branchId = form.branchId || null; }
        await api.identities.update(editing._id, payload);
        toast.success("User updated.");
        setOpen(false);
        load();
      } else {
        const payload = { ...form, password: form.password || undefined, project: selectedRole?.project || MEDICAL_PROJECT };
        const res = await api.identities.create(payload);
        toast.success("User created.");
        if (res.tempPassword) setTempPassword({ email: payload.email, password: res.tempPassword });
        else setOpen(false);
        load();
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not save the user.");
    } finally {
      setSaving(false);
    }
  };

  const resetPassword = async (row) => {
    if (!window.confirm(`Reset the password for ${row.email}?`)) return;
    try {
      const res = await api.identities.resetPassword(row._id, {});
      toast.success("Password reset.");
      setTempPassword({ email: row.email, password: res.tempPassword });
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not reset the password.");
    }
  };

  const toggleStatus = async (row) => {
    const nextActive = !(row.isActive !== false && !row.isSuspended);
    try {
      await api.identities.setStatus(row._id, { isActive: nextActive, isSuspended: !nextActive });
      toast.success(nextActive ? "User activated." : "User suspended.");
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not change the status.");
    }
  };

  const remove = async (row) => {
    if (!window.confirm(`Deactivate ${row.email}?`)) return;
    try { await api.identities.remove(row._id); toast.success("User deactivated."); load(); }
    catch (err) { toast.error(err?.response?.data?.message || "Could not deactivate the user."); }
  };

  const columns = [
    { key: "name", header: "Name", render: (r) => (
      <div>
        <div className="font-medium flex items-center gap-1.5">
          {r.name}
          {r.isSuperAdmin && <span className="text-[10px] rounded bg-indigo-100 text-indigo-700 px-1">SA</span>}
        </div>
        <div className="text-xs text-muted-foreground">{r.email || "—"}</div>
      </div>
    ) },
    { key: "phone", header: "Phone", render: (r) => (r.phone ? fmtPhone(r.phone) : "—") },
    { key: "role", header: "Role", render: (r) => <span className="capitalize">{r.roleLabel || roleLabel(r.role)}</span> },
    { key: "branchId", header: "Branch", render: (r) => (isSuper ? branchName(r.branchId) : "—") },
    { key: "lastLoginAt", header: "Last login", render: (r) => (r.lastLoginAt ? date(r.lastLoginAt) : "Never") },
    { key: "status", header: "Status", render: (r) => <StatusBadge status={r.isSuspended || r.isActive === false ? "suspended" : "active"} /> },
    { key: "actions", header: "", className: "text-right", render: (r) => {
      // The primary Super Admin row is protected — never suspend or delete it.
      const protectedRow = r.isSuperAdmin || String(r.role).toLowerCase() === "superadmin";
      return (
        <div className="flex justify-end gap-1">
          <Button variant="ghost" size="icon" title="Reset password" onClick={() => resetPassword(r)}><KeyRound className="h-4 w-4" /></Button>
          <Button variant="ghost" size="icon" title="Edit" onClick={() => openEdit(r)}><Pencil className="h-4 w-4" /></Button>
          {protectedRow ? (
            <span className="self-center text-[10px] rounded bg-indigo-50 text-indigo-700 px-1.5 py-1 dark:bg-indigo-950 dark:text-indigo-300" title="The Super Admin account cannot be suspended or deleted">Protected</span>
          ) : (
            <>
              <Button variant="ghost" size="icon" title="Activate / suspend" onClick={() => toggleStatus(r)}><UserCog className="h-4 w-4" /></Button>
              <Button variant="ghost" size="icon" title="Deactivate" onClick={() => remove(r)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
            </>
          )}
        </div>
      );
    } },
  ];

  return (
    <div>
      <PageHeader
        title="Users & Staff"
        subtitle="Manage PHCP medical admins, doctors, nurses, pharmacists, lab technicians, receptionists and patients across branches"
        actions={<Button onClick={openCreate}><Plus className="h-4 w-4" /> New user</Button>}
      />

      <SectionCard bodyClassName="p-0">
        <div className="p-4 border-b flex flex-wrap items-center gap-3">
          <SearchBar value={q} onChange={setQ} placeholder="Search users…" onSubmit={() => { setPage(1); load(); }} />
          {isSuper && (
            <Select value={locationId} onChange={(e) => { setLocationId(e.target.value); setPage(1); }} className="w-full sm:w-56" title="Filter by branch">
              <option value="">All branches</option>
              {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </Select>
          )}
          <Select value={roleFilter} onChange={(e) => { setRoleFilter(e.target.value); setPage(1); }} className="w-full sm:w-52 sm:ml-auto">
            <option value="">All roles</option>
            {assignableRoles.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
          </Select>
        </div>
        <div className="p-4">
          <DataTable columns={columns} rows={rows} loading={loading} />
          <Pagination page={meta.page} pages={meta.pages} total={meta.total} onPage={setPage} />
        </div>
      </SectionCard>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? "Edit user" : "New user"}
        size="lg"
        footer={
          tempPassword ? (
            <Button onClick={() => setOpen(false)}>Done</Button>
          ) : (
            <>
              <Button variant="outline" type="button" onClick={() => setOpen(false)}>Cancel</Button>
              <Button onClick={save} disabled={saving}>{saving ? "Saving…" : "Save user"}</Button>
            </>
          )
        }
      >
        {tempPassword ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">Account created for <span className="font-medium text-foreground">{tempPassword.email}</span>. Share this temporary password securely — the user must change it on first login.</p>
            <div className="rounded-lg border bg-muted/50 p-4 text-center">
              <div className="text-xs text-muted-foreground mb-1">Temporary password</div>
              <div className="text-lg font-mono font-semibold tracking-wide">{tempPassword.password}</div>
            </div>
          </div>
        ) : (
          <form onSubmit={save} className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <FormField label="Full name" required><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></FormField>
              <FormField label="Email" required><Input type="email" value={form.email} disabled={!!editing} onChange={(e) => setForm({ ...form, email: e.target.value })} /></FormField>
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              <FormField label="Phone"><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="01XXXXXXXXX" /></FormField>
              <FormField label="Role" required hint="The role also sets the user's medical project and permissions.">
                <Select value={form.role} onChange={(e) => { const r = assignableRoles.find((x) => x.key === e.target.value); setForm({ ...form, role: e.target.value, project: r?.project || MEDICAL_PROJECT }); }}>
                  <option value="">Select role</option>
                  {groupedRoles.map(({ group, items }) => (
                    <optgroup key={group} label={group}>
                      {items.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
                    </optgroup>
                  ))}
                </Select>
              </FormField>
            </div>
            {isSuper ? (
              <FormField label="Branch" hint="Only branches where the medical programme is enabled.">
                <Select value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })}>
                  <option value="">No specific branch</option>
                  {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                </Select>
              </FormField>
            ) : (
              <p className="text-xs text-muted-foreground">This user will be created in your branch with the selected role's permissions.</p>
            )}
            {!editing && (
              <FormField label="Password" hint="Leave blank to auto-generate a temporary password.">
                <Input type="text" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="Optional" />
              </FormField>
            )}
          </form>
        )}
      </Modal>
    </div>
  );
}
