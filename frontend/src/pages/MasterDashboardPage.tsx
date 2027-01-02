import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  Users,
  UserCheck,
  UserX,
  Building2,
  Search,
  Pencil,
  Trash2,
  Lock,
  Eye,
  EyeOff,
  Save,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import type { UserProfile, UserRole } from '@tradebook/shared';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { cn, formatDateShort } from '@/lib/utils';
import { StatCard } from '@/components/shared/StatCard';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SelectNative } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface WorkspaceGroup {
  workspaceId: string;
  owner: UserProfile | null;
  subUsers: UserProfile[];
}

interface MasterOverviewResponse {
  stats: {
    totalUsers: number;
    totalWorkspaces: number;
    totalSubUsers: number;
    activeUsers: number;
    disabledUsers: number;
  };
  workspaces: WorkspaceGroup[];
}

export const MasterDashboardPage: React.FC = () => {
  const { user: currentUser } = useAuth();
  const [data, setData] = useState<MasterOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // Edit user modal
  const [editUser, setEditUser] = useState<UserProfile | null>(null);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('admin');
  const [editStatus, setEditStatus] = useState<'active' | 'disabled' | 'invited'>('active');
  const [editNewPassword, setEditNewPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [saving, setSaving] = useState(false);

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<UserProfile | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<MasterOverviewResponse>('/api/admin/master/overview');
      setData(res);
      // Auto-expand workspaces that have sub-users
      const initialExpanded: Record<string, boolean> = {};
      for (const ws of res.workspaces) {
        if (ws.subUsers.length > 0) initialExpanded[ws.workspaceId] = true;
      }
      setExpanded((prev) => ({ ...initialExpanded, ...prev }));
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to load Master Dashboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const flash = (m: string) => {
    setErr(null);
    setMsg(m);
    setTimeout(() => setMsg(null), 4000);
  };

  const openEdit = (u: UserProfile) => {
    setEditUser(u);
    setEditName(u.displayName);
    setEditEmail(u.email || '');
    setEditRole(u.role);
    setEditStatus(u.status);
    setEditNewPassword('');
    setShowPass(false);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editUser) return;
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        displayName: editName.trim(),
        email: editEmail.trim(),
        role: editRole,
        status: editStatus,
      };
      if (editNewPassword.trim().length > 0) {
        payload.newPassword = editNewPassword.trim();
      }
      await apiRequest(`/api/admin/users/${editUser.uid}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setEditUser(null);
      await load();
      flash(editNewPassword.trim() ? 'User updated and password reset.' : 'User updated.');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Could not update user.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (u: UserProfile) => {
    try {
      const next = u.status === 'active' ? 'disabled' : 'active';
      await apiRequest(`/api/admin/users/${u.uid}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: next }),
      });
      await load();
      flash(`${u.displayName} is now ${next}.`);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Action failed.');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/api/admin/users/${deleteTarget.uid}`, { method: 'DELETE' });
      setDeleteTarget(null);
      await load();
      flash('User deleted.');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Delete failed.');
    } finally {
      setDeleting(false);
    }
  };

  const q = search.trim().toLowerCase();
  const filteredWorkspaces = (data?.workspaces ?? []).filter((ws) => {
    if (!q) return true;
    const matchUser = (u: UserProfile) =>
      u.displayName.toLowerCase().includes(q) ||
      u.phone.toLowerCase().includes(q) ||
      (u.email ?? '').toLowerCase().includes(q);
    return (ws.owner && matchUser(ws.owner)) || ws.subUsers.some(matchUser);
  });

  const renderUserActions = (u: UserProfile) => (
    <div className="flex items-center justify-end gap-1.5 flex-wrap">
      <Button variant="outline" size="sm" className="h-7 px-2.5 text-[11px]" onClick={() => openEdit(u)}>
        <Pencil className="h-3 w-3" /> Edit
      </Button>
      {u.uid !== currentUser?.uid && u.role !== 'owner' && (
        <>
          <Button
            variant="outline"
            size="sm"
            className="h-7 px-2.5 text-[11px]"
            onClick={() => handleToggleStatus(u)}
          >
            {u.status === 'active' ? 'Disable' : 'Enable'}
          </Button>
          <button
            type="button"
            onClick={() => setDeleteTarget(u)}
            className="p-1.5 rounded-md bg-red-500/10 text-red-400 hover:bg-red-500/20"
            title="Delete user"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-2xl font-bold text-white flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-400" /> Master Dashboard
          </h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Manage all registered accounts & sub-users — private trading data is never exposed
          </p>
        </div>
      </div>

      {/* Privacy guarantee banner */}
      <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] px-4 py-3 text-xs text-emerald-200 flex items-center gap-2.5">
        <Lock className="h-4 w-4 text-emerald-400 shrink-0" />
        <span>
          <strong>Strict Privacy Enabled:</strong> This dashboard exposes account metadata only. Other users&apos; trades, P/L, balances, journals, and notes cannot be viewed here.
        </span>
      </div>

      {msg && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4" /> {msg}
        </div>
      )}
      {err && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
          {err}
        </div>
      )}

      {data && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5 sm:gap-3.5">
          <StatCard label="Total Users" value={String(data.stats.totalUsers)} icon={Users} />
          <StatCard label="Accounts" value={String(data.stats.totalWorkspaces)} icon={Building2} />
          <StatCard label="Sub-Users" value={String(data.stats.totalSubUsers)} icon={Users} />
          <StatCard label="Active" value={String(data.stats.activeUsers)} tone="profit" icon={UserCheck} />
          <StatCard
            label="Disabled"
            value={String(data.stats.disabledUsers)}
            tone={data.stats.disabledUsers > 0 ? 'loss' : 'default'}
            icon={UserX}
          />
        </div>
      )}

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="h-4 w-4 text-zinc-500 absolute left-3 top-2.5" />
        <Input
          placeholder="Search any user by name, mobile, or email..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9"
        />
      </div>

      {/* Workspaces & Sub-users tree */}
      <Card>
        <CardHeader>
          <CardTitle>All Accounts & Sub-Users ({filteredWorkspaces.length})</CardTitle>
          <CardDescription>Click any account row to expand or collapse its sub-users</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {loading ? (
            <p className="text-xs text-zinc-500 py-6 text-center">Loading users...</p>
          ) : filteredWorkspaces.length === 0 ? (
            <p className="text-xs text-zinc-500 py-6 text-center">No matching users found.</p>
          ) : (
            filteredWorkspaces.map((ws) => {
              const parent = ws.owner;
              const isOpen = Boolean(expanded[ws.workspaceId]);
              if (!parent) return null;

              return (
                <div
                  key={ws.workspaceId}
                  className="rounded-xl border border-white/[0.08] bg-white/[0.02] overflow-hidden"
                >
                  {/* Parent workspace account */}
                  <div className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div
                      onClick={() =>
                        ws.subUsers.length > 0 &&
                        setExpanded((p) => ({ ...p, [ws.workspaceId]: !isOpen }))
                      }
                      className={cn(
                        'flex items-start gap-2.5 min-w-0',
                        ws.subUsers.length > 0 && 'cursor-pointer',
                      )}
                    >
                      <div className="mt-1 text-zinc-500 w-4 shrink-0">
                        {ws.subUsers.length > 0 ? (
                          isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />
                        ) : null}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-white">{parent.displayName}</span>
                          <Badge variant={parent.role === 'owner' ? 'default' : 'info'} className="uppercase text-[9px]">
                            {parent.role}
                          </Badge>
                          <Badge variant={parent.status === 'active' ? 'default' : 'destructive'}>
                            {parent.status}
                          </Badge>
                          {ws.subUsers.length > 0 && (
                            <Badge variant="secondary">
                              {ws.subUsers.length} sub-user{ws.subUsers.length === 1 ? '' : 's'}
                            </Badge>
                          )}
                        </div>
                        <div className="text-[11px] text-zinc-400 mt-1 num">
                          {parent.phone}
                          {parent.email ? ` · ${parent.email}` : ''}
                          {' · Joined '}
                          {formatDateShort(parent.createdAt.slice(0, 10))}
                        </div>
                      </div>
                    </div>
                    {renderUserActions(parent)}
                  </div>

                  {/* Nested Sub-users */}
                  {isOpen && ws.subUsers.length > 0 && (
                    <div className="border-t border-white/[0.06] bg-black/25 divide-y divide-white/[0.05]">
                      {ws.subUsers.map((sub) => (
                        <div
                          key={sub.uid}
                          className="pl-9 sm:pl-12 pr-3.5 sm:pr-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-medium text-zinc-100">{sub.displayName}</span>
                              <Badge variant="secondary" className="uppercase text-[9px]">{sub.role}</Badge>
                              <Badge variant={sub.status === 'active' ? 'default' : 'destructive'}>
                                {sub.status}
                              </Badge>
                            </div>
                            <div className="text-[11px] text-zinc-500 mt-0.5 num">
                              {sub.phone}
                              {sub.email ? ` · ${sub.email}` : ''}
                            </div>
                          </div>
                          {renderUserActions(sub)}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      {/* Edit User Modal */}
      <Dialog open={Boolean(editUser)} onOpenChange={(o) => !o && setEditUser(null)}>
        <DialogContent className="max-w-md">
          {editUser && (
            <>
              <DialogHeader>
                <DialogTitle>Edit Account — {editUser.displayName}</DialogTitle>
                <DialogDescription>Mobile: {editUser.phone}</DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSaveEdit} className="space-y-4">
                <div className="space-y-1.5">
                  <Label>Full Name</Label>
                  <Input value={editName} onChange={(e) => setEditName(e.target.value)} minLength={2} required />
                </div>
                <div className="space-y-1.5">
                  <Label>Email (Optional)</Label>
                  <Input type="email" value={editEmail} onChange={(e) => setEditEmail(e.target.value)} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>Role</Label>
                    <SelectNative
                      value={editRole}
                      onChange={(e) => setEditRole(e.target.value as UserRole)}
                      disabled={editUser.role === 'owner'}
                    >
                      <option value="admin">Admin</option>
                      <option value="trader">Trader / User</option>
                      <option value="viewer">Read-only Viewer</option>
                      {editUser.role === 'owner' && <option value="owner">Owner</option>}
                    </SelectNative>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Status</Label>
                    <SelectNative
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value as 'active' | 'disabled' | 'invited')}
                      disabled={editUser.uid === currentUser?.uid}
                    >
                      <option value="active">Active</option>
                      <option value="disabled">Disabled</option>
                    </SelectNative>
                  </div>
                </div>
                <div className="space-y-1.5 pt-2 border-t border-white/[0.07]">
                  <Label>Set New Password (Optional)</Label>
                  <div className="relative">
                    <Input
                      type={showPass ? 'text' : 'password'}
                      value={editNewPassword}
                      onChange={(e) => setEditNewPassword(e.target.value)}
                      minLength={6}
                      placeholder="Leave blank to keep current password"
                      className="pr-9"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((s) => !s)}
                      className="absolute right-3 top-2.5 text-zinc-500 hover:text-zinc-300"
                    >
                      {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <p className="text-[11px] text-zinc-500">
                    Passwords are one-way encrypted (bcrypt) and cannot be viewed — enter a new one to reset.
                  </p>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => setEditUser(null)}>
                    Cancel
                  </Button>
                  <Button type="submit" size="sm" disabled={saving}>
                    <Save className="h-3.5 w-3.5" /> {saving ? 'Saving...' : 'Save Changes'}
                  </Button>
                </div>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title={`Delete ${deleteTarget?.displayName ?? 'user'}?`}
        description="This permanently removes their login credentials and profile."
        confirmLabel="Delete User"
        loading={deleting}
        onConfirm={handleDelete}
      />
    </div>
  );
};
