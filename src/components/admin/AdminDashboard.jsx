import { useMemo, useState } from "react";
import { toast } from "sonner";
import { LogOut, Pencil, ScrollText, Trash2, UserPlus, Users } from "lucide-react";

import { Button } from "../ui/button";
import { EmptyState } from "../ui/empty-state";
import { ErrorState } from "../ui/error-state";
import { LoadingState } from "../ui/loading-state";
import { CollectionPagination, usePaginatedItems } from "../ui/collection-pagination";
import { RoleLayout } from "../RoleLayout";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";

import {
  createAdminUser,
  deleteAdminUser,
  getAdminDashboardData,
  getAdminRequestOptions,
  updateAdminUser,
} from "../../api/admin";
import { useAuth } from "../../utils/authContext";
import { useApiMutation, useApiResource } from "../../utils/useApiResource";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const ROLE_OPTIONS = [
  { value: "godam", label: "Owner / Manager" },
  { value: "vendor", label: "Vendor" },
  { value: "admin", label: "Administrator" },
];

const roleLabel = (role) =>
  ROLE_OPTIONS.find((r) => r.value === String(role || "").toLowerCase())?.label || "User";

const AUDIT_LABELS = {
  create_user: "User created",
  update_user: "User updated",
  delete_user: "User deleted",
};

const auditLabel = (action) =>
  AUDIT_LABELS[action] || String(action || "Action").replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

function formatTime(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
}

function RoleSelect({ value, onChange, id }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger id={id} className="w-full">
        <SelectValue placeholder="Select role" />
      </SelectTrigger>
      <SelectContent>
        {ROLE_OPTIONS.map((r) => (
          <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function VendorSelect({ value, onChange, vendors, id }) {
  return (
    <Select value={value ? String(value) : ""} onValueChange={(v) => onChange(String(v))}>
      <SelectTrigger id={id} className="w-full">
        <SelectValue placeholder="Select vendor" />
      </SelectTrigger>
      <SelectContent className="max-h-60 overflow-y-auto">
        {vendors.map((v) => (
          <SelectItem key={String(v.vendor_id)} value={String(v.vendor_id)}>
            {v.vendor_name} ({v.vendor_type})
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function AdminDashboard() {
  const { logout, devAdminBypass } = useAuth();
  const [activeTab, setActiveTab] = useState("users");

  const requestOptions = useMemo(() => getAdminRequestOptions(devAdminBypass), [devAdminBypass]);
  const { data, loading, error, refetch: loadAll } = useApiResource(
    () => getAdminDashboardData(requestOptions),
    { deps: [devAdminBypass] }
  );

  const profiles = data?.profiles || [];
  const vendors = useMemo(() => data?.vendors || [], [data]);
  const audit = data?.audit || [];
  const { paginatedItems: pagedProfiles, paginationProps: profilesPagination } = usePaginatedItems(profiles);
  const { paginatedItems: pagedAudit, paginationProps: auditPagination } = usePaginatedItems(audit);

  // create form
  const [role, setRole] = useState("vendor");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [vendorId, setVendorId] = useState("");

  // edit dialog
  const [editing, setEditing] = useState(null);
  const [editRole, setEditRole] = useState("vendor");
  const [editEmail, setEditEmail] = useState("");
  const [editVendorId, setEditVendorId] = useState("");
  const [editPassword, setEditPassword] = useState("");

  // delete dialog
  const [deleting, setDeleting] = useState(null);

  const { mutate: saveUser, loading: saving } = useApiMutation(
    (id, payload) => updateAdminUser(id, payload, requestOptions),
    { successMessage: "User updated", refreshOnSuccess: false }
  );
  const { mutate: removeUser, loading: removing } = useApiMutation(
    (id) => deleteAdminUser(id, requestOptions),
    { successMessage: "User deleted", refreshOnSuccess: false }
  );
  const { mutate: addUser, loading: creating } = useApiMutation(
    (payload) => createAdminUser(payload, requestOptions),
    { successMessage: "User created", refreshOnSuccess: false }
  );

  const openEdit = (p) => {
    setEditing(p);
    setEditRole(p.role || "vendor");
    setEditEmail(p.email || "");
    setEditVendorId(p.vendor_id || "");
    setEditPassword("");
  };

  const handleSaveEdit = async () => {
    if (!editing) return;
    const nextEmail = editEmail.trim();
    if (!EMAIL_PATTERN.test(nextEmail)) return toast.error("Enter a valid email address");
    if (editPassword && editPassword.length < 8) return toast.error("Password must be at least 8 characters");
    if (editRole === "vendor" && !editVendorId) return toast.error("Select a vendor for this account");

    try {
      await saveUser(editing.id, {
        role: editRole,
        email: nextEmail,
        vendor_id: editRole === "vendor" ? editVendorId : undefined,
        password: editPassword || undefined,
      });
      setEditing(null);
      await loadAll();
    } catch (_err) {
      // useApiMutation surfaces the server message.
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    try {
      await removeUser(deleting.id);
      setDeleting(null);
      await loadAll();
    } catch (_err) {
      // useApiMutation surfaces the server message.
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    const nextEmail = email.trim();
    if (!EMAIL_PATTERN.test(nextEmail)) return toast.error("Enter a valid email address");
    if (password.length < 8) return toast.error("Password must be at least 8 characters");
    if (role === "vendor" && !vendorId) return toast.error("Select a vendor for this account");

    try {
      await addUser({
        role,
        email: nextEmail,
        password,
        vendor_id: role === "vendor" ? vendorId : undefined,
      });
      setEmail("");
      setPassword("");
      setVendorId("");
      await loadAll();
      setActiveTab("users");
    } catch (_err) {
      // useApiMutation surfaces the server message.
    }
  };

  const headerActions = (
    <Button variant="ghost" size="sm" onClick={logout} aria-label="Log out" className="gt-header-logout">
      <LogOut aria-hidden="true" /> <span className="gt-header-logout__text">Log out</span>
    </Button>
  );

  const navigationItems = [
    { value: "users", label: "Users", icon: <Users className="h-5 w-5" /> },
    { value: "create", label: "Add user", accessibleLabel: "Add user", icon: <UserPlus className="h-5 w-5" /> },
    { value: "audit", label: "Activity", accessibleLabel: "Activity log", icon: <ScrollText className="h-5 w-5" /> },
  ];

  if (loading && !data) {
    return (
      <RoleLayout role="admin" headerActions={headerActions}>
        <LoadingState variant="spinner" label="Loading administration" />
      </RoleLayout>
    );
  }

  if (error && !data) {
    const bypassDisabled = devAdminBypass && String(error?.message || "").toLowerCase().includes("dev admin bypass");
    return (
      <RoleLayout role="admin" headerActions={headerActions}>
        <ErrorState
          error={bypassDisabled ? "Development admin access is turned off on the server. Sign in with an administrator account." : error}
          onRetry={loadAll}
          retrying={loading}
        />
      </RoleLayout>
    );
  }

  return (
    <RoleLayout
      role="admin"
      headerActions={headerActions}
      navItems={navigationItems}
      activeNav={activeTab}
      onNavigate={setActiveTab}
      contentWidth="wide"
      sectionKey={`admin:${activeTab}`}
    >
      <div className="gt-vendor">
        {activeTab === "users" ? (
          <section className="gt-panel" aria-labelledby="users-title">
            <header className="gt-panel__head">
              <div>
                <h2 id="users-title" className="gt-panel__title">Users</h2>
                <p className="gt-muted">{profiles.length} accounts can sign in to this system.</p>
              </div>
              <Button variant="outline" onClick={loadAll} disabled={loading}>Refresh</Button>
            </header>

            {profiles.length === 0 ? (
              <EmptyState icon={Users} title="No users yet" message="Add a user to get started." />
            ) : (
              <>
                <ul className="gt-users">
                  {pagedProfiles.map((p) => (
                    <li key={p.id} className="gt-user">
                      <span className="gt-avatar gt-avatar--sm" aria-hidden="true">
                        {String(p.email || "?").charAt(0).toUpperCase()}
                      </span>
                      <div className="gt-user__main">
                        <div className="gt-user__email">{p.email || "No email"}</div>
                        <div className="gt-user__meta">
                          <span className="gt-pill" data-tone={p.role === "admin" ? "danger" : p.role === "vendor" ? "info" : "success"}>
                            {roleLabel(p.role)}
                          </span>
                          {p.vendor_name ? <span className="gt-muted">{p.vendor_name}{p.vendor_type ? ` · ${p.vendor_type}` : ""}</span> : null}
                          {p.role === "godam" && p.godown_name ? <span className="gt-muted">{p.godown_name}</span> : null}
                        </div>
                      </div>
                      <div className="gt-user__actions">
                        <Button size="sm" variant="outline" onClick={() => openEdit(p)} aria-label={`Edit ${p.email || "user"}`}>
                          <Pencil aria-hidden="true" /> <span className="gt-user__btn-text">Edit</span>
                        </Button>
                        <Button size="sm" variant="outline" className="gt-btn-danger-outline" onClick={() => setDeleting(p)} aria-label={`Delete ${p.email || "user"}`}>
                          <Trash2 aria-hidden="true" /> <span className="gt-user__btn-text">Delete</span>
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
                <CollectionPagination {...profilesPagination} label="Users" />
              </>
            )}
          </section>
        ) : null}

        {activeTab === "create" ? (
          <section className="gt-panel gt-panel--narrow" aria-labelledby="create-title">
            <header className="gt-panel__head">
              <div>
                <h2 id="create-title" className="gt-panel__title">Add user</h2>
                <p className="gt-muted">The user signs in with this email address and password.</p>
              </div>
            </header>
            <form className="gt-form" onSubmit={handleCreate} noValidate>
              <div className="gt-field">
                <Label htmlFor="create-role">Role</Label>
                <RoleSelect id="create-role" value={role} onChange={(v) => { setRole(v); if (v !== "vendor") setVendorId(""); }} />
              </div>
              {role === "vendor" ? (
                <div className="gt-field">
                  <Label htmlFor="create-vendor">Vendor</Label>
                  <VendorSelect id="create-vendor" value={vendorId} onChange={setVendorId} vendors={vendors} />
                </div>
              ) : null}
              <div className="gt-field">
                <Label htmlFor="create-email">Email address</Label>
                <Input id="create-email" type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@gmail.com" />
              </div>
              <div className="gt-field">
                <Label htmlFor="create-password">Password</Label>
                <Input id="create-password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 8 characters" />
              </div>
              <Button type="submit" className="gt-btn-lg" disabled={creating}>
                <UserPlus aria-hidden="true" /> {creating ? "Creating…" : "Create user"}
              </Button>
            </form>
          </section>
        ) : null}

        {activeTab === "audit" ? (
          <section className="gt-panel" aria-labelledby="audit-title">
            <header className="gt-panel__head">
              <div>
                <h2 id="audit-title" className="gt-panel__title">Activity log</h2>
                <p className="gt-muted">Recent administrative actions.</p>
              </div>
              <Button variant="outline" onClick={loadAll} disabled={loading}>Refresh</Button>
            </header>
            {audit.length === 0 ? (
              <EmptyState icon={ScrollText} title="No activity yet" message="Administrative actions will appear here." />
            ) : (
              <>
                <ul className="gt-users">
                  {pagedAudit.map((a) => (
                    <li key={a.id} className="gt-user">
                      <div className="gt-user__main">
                        <div className="gt-user__email">{auditLabel(a.action)}</div>
                        <div className="gt-user__meta">
                          {a.details?.email ? <span className="gt-muted">{a.details.email}</span> : null}
                          <span className="gt-muted">{formatTime(a.created_at)}</span>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
                <CollectionPagination {...auditPagination} label="Activity log" />
              </>
            )}
          </section>
        ) : null}
      </div>

      <Dialog open={Boolean(editing)} onOpenChange={(open) => (!open && !saving ? setEditing(null) : null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit user</DialogTitle>
            <DialogDescription>Change the role, email address or password.</DialogDescription>
          </DialogHeader>
          <div className="gt-form">
            <div className="gt-field">
              <Label htmlFor="edit-role">Role</Label>
              <RoleSelect id="edit-role" value={editRole} onChange={setEditRole} />
            </div>
            {editRole === "vendor" ? (
              <div className="gt-field">
                <Label htmlFor="edit-vendor">Vendor</Label>
                <VendorSelect id="edit-vendor" value={editVendorId} onChange={setEditVendorId} vendors={vendors} />
              </div>
            ) : null}
            <div className="gt-field">
              <Label htmlFor="edit-email">Email address</Label>
              <Input id="edit-email" type="email" value={editEmail} onChange={(e) => setEditEmail(e.target.value)} />
            </div>
            <div className="gt-field">
              <Label htmlFor="edit-password">New password (optional)</Label>
              <Input id="edit-password" type="password" autoComplete="new-password" value={editPassword} onChange={(e) => setEditPassword(e.target.value)} placeholder="Leave empty to keep the current one" />
            </div>
            <div className="gt-dialog-actions">
              <Button variant="outline" onClick={() => setEditing(null)} disabled={saving}>Cancel</Button>
              <Button onClick={handleSaveEdit} disabled={saving}>{saving ? "Saving…" : "Save changes"}</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deleting)} onOpenChange={(open) => (!open && !removing ? setDeleting(null) : null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete this user?</DialogTitle>
            <DialogDescription>
              {deleting?.email || "This user"} will no longer be able to sign in. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="gt-dialog-actions">
            <Button variant="outline" onClick={() => setDeleting(null)} disabled={removing}>Cancel</Button>
            <Button variant="destructive" onClick={handleDelete} disabled={removing}>{removing ? "Deleting…" : "Delete user"}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </RoleLayout>
  );
}
