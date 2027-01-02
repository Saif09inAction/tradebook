import React, { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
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
  UserPlus,
  Download,
  Megaphone,
  History,
  Sliders,
  LogOut,
  TrendingUp,
  HardDrive,
  RefreshCw,
} from 'lucide-react';
import type { AuditLogEntry, PlatformConfig, UserProfile, UserRole } from '@tradebook/shared';
import { apiDownload, apiRequest } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { cn, formatDateShort } from '@/lib/utils';
import { StatCard } from '@/components/shared/StatCard';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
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
    newLast7Days: number;
    googleUsers: number;
    mobileUsers: number;
  };
  workspaces: WorkspaceGroup[];
  signupTrend: Array<{ date: string; count: number }>;
  config: PlatformConfig;
}

interface StorageUsageResponse {
  totals: {
    totalDocs: number;
    totalFirestoreBytes: number;
    firestoreFreeLimitBytes: number;
    totalStorageFiles: number;
    totalStorageBytes: number;
    storageFreeLimitBytes: number;
    storageAvailable: boolean;
    auditDocs: number;
    auditBytes: number;
  };
  workspaces: Array<{
    workspaceId: string;
    ownerName: string;
    ownerContact: string;
    role: string;
    docCount: number;
    firestoreBytes: number;
    storageFiles: number;
    storageBytes: number;
    collections: Record<string, number>;
  }>;
}

const formatBytes = (bytes: number): string => {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(3)} GB`;
};

export const MasterDashboardPage: React.FC = () => {
  const { user: currentUser, refreshPlatformConfig, refreshProfile, logout } = useAuth();
  const [data, setData] = useState<MasterOverviewResponse | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [storageUsage, setStorageUsage] = useState<StorageUsageResponse | null>(null);
  const [loadingStorage, setLoadingStorage] = useState(false);
  const [configDraft, setConfigDraft] = useState<PlatformConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // Create User Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [cName, setCName] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [cEmail, setCEmail] = useState('');
  const [cPass, setCPass] = useState('');
  const [cRole, setCRole] = useState<UserRole>('admin');
  const [cWorkspace, setCWorkspace] = useState('__NEW__');
  const [creating, setCreating] = useState(false);

  // Edit User Modal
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

  // Broadcast form
  const [bTitle, setBTitle] = useState('');
  const [bMessage, setBMessage] = useState('');
  const [bSeverity, setBSeverity] = useState<'info' | 'success' | 'warning' | 'danger'>('info');
  const [bAudience, setBAudience] = useState<'all' | 'admins_only'>('all');
  const [broadcasting, setBroadcasting] = useState(false);

  // Owner Account settings
  const [ownerName, setOwnerName] = useState(currentUser?.displayName || '');
  const [ownerEmail, setOwnerEmail] = useState(currentUser?.email || '');
  const [curPass, setCurPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [phonePass, setPhonePass] = useState('');
  const [newPhone, setNewPhone] = useState('');

  const flash = (m: string) => {
    setErr(null);
    setMsg(m);
    setTimeout(() => setMsg(null), 4000);
  };

  const loadAll = async () => {
    setLoading(true);
    try {
      const [ov, audit] = await Promise.all([
        apiRequest<MasterOverviewResponse>('/api/admin/master/overview'),
        apiRequest<{ logs: AuditLogEntry[] }>('/api/admin/master/audit'),
      ]);
      setData(ov);
      setConfigDraft(ov.config);
      setAuditLogs(audit.logs);

      const initialExpanded: Record<string, boolean> = {};
      for (const ws of ov.workspaces) {
        if (ws.subUsers.length > 0) initialExpanded[ws.workspaceId] = true;
      }
      setExpanded((prev) => ({ ...initialExpanded, ...prev }));
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to load Master Control Center.');
    } finally {
      setLoading(false);
    }
  };

  const loadStorage = async () => {
    setLoadingStorage(true);
    try {
      const res = await apiRequest<StorageUsageResponse>('/api/admin/master/storage');
      setStorageUsage(res);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to measure Firebase usage.');
    } finally {
      setLoadingStorage(false);
    }
  };

  useEffect(() => {
    void loadAll();
    void loadStorage();
  }, []);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      await apiRequest('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          displayName: cName.trim(),
          phone: cPhone.trim(),
          email: cEmail.trim() || undefined,
          password: cPass,
          role: cWorkspace === '__NEW__' ? 'admin' : cRole,
          workspaceId: cWorkspace,
        }),
      });
      setCreateOpen(false);
      setCName('');
      setCPhone('');
      setCEmail('');
      setCPass('');
      await loadAll();
      flash('New user created successfully.');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Could not create user.');
    } finally {
      setCreating(false);
    }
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
      await loadAll();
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
      await loadAll();
      flash(`${u.displayName} is now ${next}.`);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Action failed.');
    }
  };

  const handleRevokeSessions = async (u: UserProfile) => {
    try {
      await apiRequest(`/api/admin/users/${u.uid}/revoke`, { method: 'POST' });
      await loadAll();
      flash(`Force signed out ${u.displayName} from all devices.`);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Could not revoke sessions.');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/api/admin/users/${deleteTarget.uid}`, { method: 'DELETE' });
      setDeleteTarget(null);
      await loadAll();
      flash('User deleted.');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Delete failed.');
    } finally {
      setDeleting(false);
    }
  };

  const handleSaveConfig = async () => {
    if (!configDraft) return;
    try {
      const res = await apiRequest<{ config: PlatformConfig; message: string }>(
        '/api/admin/master/config',
        {
          method: 'PUT',
          body: JSON.stringify({
            allowPublicSignup: configDraft.allowPublicSignup,
            allowGoogleLogin: configDraft.allowGoogleLogin,
            maintenanceMode: configDraft.maintenanceMode,
            maintenanceMessage: configDraft.maintenanceMessage,
            announcementEnabled: configDraft.announcementEnabled,
            announcementMessage: configDraft.announcementMessage,
            announcementType: configDraft.announcementType,
            aiInsightsEnabled: configDraft.aiInsightsEnabled,
            liveMarketQuotesEnabled: configDraft.liveMarketQuotesEnabled,
            maxUsersPerWorkspace: Number(configDraft.maxUsersPerWorkspace) || 10,
          }),
        },
      );
      setConfigDraft(res.config);
      await Promise.all([refreshPlatformConfig(), loadAll()]);
      flash('Live site controls updated immediately.');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to save platform controls.');
    }
  };

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    setBroadcasting(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/admin/master/broadcast', {
        method: 'POST',
        body: JSON.stringify({
          title: bTitle,
          message: bMessage,
          severity: bSeverity,
          audience: bAudience,
        }),
      });
      setBTitle('');
      setBMessage('');
      await loadAll();
      flash(res.message);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Broadcast failed.');
    } finally {
      setBroadcasting(false);
    }
  };

  const saveOwnerProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ displayName: ownerName, email: ownerEmail }),
      });
      await refreshProfile();
      flash('Owner profile updated.');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to update profile.');
    }
  };

  const changeOwnerPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: curPass, newPassword: newPass }),
      });
      setCurPass('');
      setNewPass('');
      flash('Password changed. Signing out...');
      setTimeout(() => void logout(), 1200);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Password change failed.');
    }
  };

  const changeOwnerPhone = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/auth/change-phone', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: phonePass, newPhone }),
      });
      setPhonePass('');
      setNewPhone('');
      await refreshProfile();
      flash('Mobile number updated.');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Phone update failed.');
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
          <Button
            variant="outline"
            size="sm"
            className="h-7 px-2 text-[11px]"
            title="Force Sign Out"
            onClick={() => handleRevokeSessions(u)}
          >
            <LogOut className="h-3 w-3" />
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
          <h1 className="text-xl sm:text-2xl font-bold text-white flex items-center gap-2">
            <ShieldCheck className="h-6 w-6 text-emerald-400" /> Master Control Center
          </h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Full website control, user management, live switches, broadcasts &amp; audit logs
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => apiDownload('/api/admin/master/export-csv', 'tradebook-users-directory.csv')}
          >
            <Download className="h-3.5 w-3.5" /> Export Users CSV
          </Button>
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <UserPlus className="h-3.5 w-3.5" /> Add User
          </Button>
        </div>
      </div>

      {/* Strict Privacy Banner */}
      <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] px-4 py-3 text-xs text-emerald-200 flex items-center gap-2.5">
        <Lock className="h-4 w-4 text-emerald-400 shrink-0" />
        <span>
          <strong>Strict Privacy Enforced:</strong> You control every account and website setting, while users&apos; private trades, P/L, balances, journals, and notes remain completely invisible to everyone (including you).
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

      <Tabs defaultValue="users">
        <TabsList>
          <TabsTrigger value="users">
            <Users className="h-3.5 w-3.5 mr-1.5" /> Users &amp; Growth
          </TabsTrigger>
          <TabsTrigger value="controls">
            <Sliders className="h-3.5 w-3.5 mr-1.5" /> Site Controls
          </TabsTrigger>
          <TabsTrigger value="broadcast">
            <Megaphone className="h-3.5 w-3.5 mr-1.5" /> Broadcast
          </TabsTrigger>
          <TabsTrigger value="audit">
            <History className="h-3.5 w-3.5 mr-1.5" /> Audit Log
          </TabsTrigger>
          <TabsTrigger value="storage">
            <HardDrive className="h-3.5 w-3.5 mr-1.5" /> Firebase Usage
          </TabsTrigger>
          <TabsTrigger value="account">
            <Lock className="h-3.5 w-3.5 mr-1.5" /> Owner Account
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: Users & Growth */}
        <TabsContent value="users" className="space-y-5">
          {data && (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3.5">
              <StatCard label="Total Users" value={String(data.stats.totalUsers)} icon={Users} />
              <StatCard label="Workspaces" value={String(data.stats.totalWorkspaces)} icon={Building2} />
              <StatCard label="Sub-Users" value={String(data.stats.totalSubUsers)} icon={Users} />
              <StatCard label="Active" value={String(data.stats.activeUsers)} tone="profit" icon={UserCheck} />
              <StatCard
                label="Disabled"
                value={String(data.stats.disabledUsers)}
                tone={data.stats.disabledUsers > 0 ? 'loss' : 'default'}
                icon={UserX}
              />
              <StatCard
                label="New (7 Days)"
                value={String(data.stats.newLast7Days)}
                sublabel={`${data.stats.googleUsers} Google · ${data.stats.mobileUsers} Mobile`}
                tone="accent"
                icon={TrendingUp}
              />
            </div>
          )}

          {data && data.signupTrend.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Signup Growth</CardTitle>
                <CardDescription>New accounts registered per day (last 14 active days)</CardDescription>
              </CardHeader>
              <CardContent className="h-[200px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.signupTrend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis dataKey="date" stroke="#71717a" fontSize={11} />
                    <YAxis stroke="#71717a" fontSize={11} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#101319', border: '1px solid rgba(255,255,255,0.12)', borderRadius: '8px', fontSize: '12px' }}
                    />
                    <Bar dataKey="count" fill="#10b981" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          )}

          <div className="relative max-w-md">
            <Search className="h-4 w-4 text-zinc-500 absolute left-3 top-2.5" />
            <Input
              placeholder="Search any user by name, mobile, or email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>

          <Card>
            <CardHeader>
              <CardTitle>All Accounts &amp; Sub-Users ({filteredWorkspaces.length})</CardTitle>
              <CardDescription>Expand any account to manage its sub-users</CardDescription>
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
                              {parent.phone || 'Google Auth'}
                              {parent.email ? ` · ${parent.email}` : ''}
                              {' · Joined '}
                              {formatDateShort(parent.createdAt.slice(0, 10))}
                              {parent.lastLoginAt ? ` · Last seen ${formatDateShort(parent.lastLoginAt.slice(0, 10))}` : ''}
                            </div>
                          </div>
                        </div>
                        {renderUserActions(parent)}
                      </div>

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
                                  {sub.phone || 'Google Auth'}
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
        </TabsContent>

        {/* TAB 2: Live Site Controls */}
        <TabsContent value="controls">
          {configDraft && (
            <Card>
              <CardHeader>
                <CardTitle>Global Website Controls</CardTitle>
                <CardDescription>Changes take effect immediately across the entire Trade Book platform</CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <label className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.03] px-4 py-3 text-xs">
                    <div>
                      <div className="font-semibold text-zinc-100">Allow Public Sign-Ups</div>
                      <div className="text-[11px] text-zinc-500">Turn off to pause new user registrations</div>
                    </div>
                    <Switch
                      checked={configDraft.allowPublicSignup}
                      onCheckedChange={(v) => setConfigDraft({ ...configDraft, allowPublicSignup: v })}
                    />
                  </label>

                  <label className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.03] px-4 py-3 text-xs">
                    <div>
                      <div className="font-semibold text-zinc-100">Allow Google Sign-In</div>
                      <div className="text-[11px] text-zinc-500">Toggle Google login button site-wide</div>
                    </div>
                    <Switch
                      checked={configDraft.allowGoogleLogin}
                      onCheckedChange={(v) => setConfigDraft({ ...configDraft, allowGoogleLogin: v })}
                    />
                  </label>

                  <label className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.03] px-4 py-3 text-xs">
                    <div>
                      <div className="font-semibold text-zinc-100">Gemini AI Insights</div>
                      <div className="text-[11px] text-zinc-500">Enable/pause AI coaching &amp; report narratives</div>
                    </div>
                    <Switch
                      checked={configDraft.aiInsightsEnabled}
                      onCheckedChange={(v) => setConfigDraft({ ...configDraft, aiInsightsEnabled: v })}
                    />
                  </label>

                  <label className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.03] px-4 py-3 text-xs">
                    <div>
                      <div className="font-semibold text-zinc-100">Live Market Quotes Feed</div>
                      <div className="text-[11px] text-zinc-500">Fetch Yahoo Finance quotes inside AI Insights</div>
                    </div>
                    <Switch
                      checked={configDraft.liveMarketQuotesEnabled}
                      onCheckedChange={(v) => setConfigDraft({ ...configDraft, liveMarketQuotesEnabled: v })}
                    />
                  </label>
                </div>

                {/* Maintenance Mode */}
                <div className="rounded-xl border border-amber-500/25 bg-amber-500/[0.05] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs font-semibold text-amber-300">Maintenance Mode</div>
                      <div className="text-[11px] text-zinc-400">
                        Temporarily locks out all regular users while keeping Owner access online
                      </div>
                    </div>
                    <Switch
                      checked={configDraft.maintenanceMode}
                      onCheckedChange={(v) => setConfigDraft({ ...configDraft, maintenanceMode: v })}
                    />
                  </div>
                  <Input
                    placeholder="Custom maintenance message shown to users..."
                    value={configDraft.maintenanceMessage}
                    onChange={(e) => setConfigDraft({ ...configDraft, maintenanceMessage: e.target.value })}
                  />
                </div>

                {/* Announcement Banner */}
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs font-semibold text-white">Top Announcement Banner</div>
                      <div className="text-[11px] text-zinc-400">
                        Show a live message banner across every trader&apos;s screen
                      </div>
                    </div>
                    <Switch
                      checked={configDraft.announcementEnabled}
                      onCheckedChange={(v) => setConfigDraft({ ...configDraft, announcementEnabled: v })}
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <SelectNative
                      value={configDraft.announcementType}
                      onChange={(e) =>
                        setConfigDraft({
                          ...configDraft,
                          announcementType: e.target.value as 'info' | 'warning' | 'success',
                        })
                      }
                    >
                      <option value="info">Info (Blue)</option>
                      <option value="success">Success (Green)</option>
                      <option value="warning">Warning (Amber)</option>
                    </SelectNative>
                    <Input
                      className="sm:col-span-3"
                      placeholder="e.g. New feature live: Try Gemini AI Live Market Quotes in Insights!"
                      value={configDraft.announcementMessage}
                      onChange={(e) => setConfigDraft({ ...configDraft, announcementMessage: e.target.value })}
                    />
                  </div>
                </div>

                <div className="max-w-xs space-y-1.5">
                  <Label>Max Users per Workspace</Label>
                  <Input
                    type="number"
                    min={1}
                    max={200}
                    value={configDraft.maxUsersPerWorkspace}
                    onChange={(e) =>
                      setConfigDraft({ ...configDraft, maxUsersPerWorkspace: Number(e.target.value) || 10 })
                    }
                  />
                </div>

                <Button size="sm" onClick={handleSaveConfig}>
                  <Save className="h-3.5 w-3.5" /> Save Global Controls
                </Button>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* TAB 3: Broadcast */}
        <TabsContent value="broadcast">
          <Card className="max-w-2xl">
            <CardHeader>
              <CardTitle>Send In-App Broadcast</CardTitle>
              <CardDescription>Delivers a notification straight to every trader&apos;s bell icon</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleBroadcast} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>Audience</Label>
                    <SelectNative
                      value={bAudience}
                      onChange={(e) => setBAudience(e.target.value as 'all' | 'admins_only')}
                    >
                      <option value="all">All Active Workspaces</option>
                      <option value="admins_only">Workspace Admins Only</option>
                    </SelectNative>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Severity / Badge</Label>
                    <SelectNative
                      value={bSeverity}
                      onChange={(e) =>
                        setBSeverity(e.target.value as 'info' | 'success' | 'warning' | 'danger')
                      }
                    >
                      <option value="info">Info</option>
                      <option value="success">Success</option>
                      <option value="warning">Warning</option>
                      <option value="danger">Important / Alert</option>
                    </SelectNative>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label>Title</Label>
                  <Input
                    placeholder="e.g. Weekend Update Live"
                    value={bTitle}
                    onChange={(e) => setBTitle(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Message</Label>
                  <Textarea
                    placeholder="Write your announcement message..."
                    value={bMessage}
                    onChange={(e) => setBMessage(e.target.value)}
                    required
                  />
                </div>
                <Button type="submit" size="sm" disabled={broadcasting}>
                  <Megaphone className="h-3.5 w-3.5" />
                  {broadcasting ? 'Sending...' : 'Send Broadcast'}
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 4: Audit Log */}
        <TabsContent value="audit">
          <Card>
            <CardHeader>
              <CardTitle>Platform Audit Log ({auditLogs.length})</CardTitle>
              <CardDescription>Tracks signups, admin edits, resets, deletions, broadcasts &amp; config updates</CardDescription>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-y border-white/[0.06] text-[10px] uppercase text-zinc-500">
                    <th className="py-2.5 px-4 text-left">Time</th>
                    <th className="py-2.5 px-3 text-left">Action</th>
                    <th className="py-2.5 px-3 text-left">Actor</th>
                    <th className="py-2.5 px-4 text-left">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {auditLogs.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-zinc-500">
                        No audit events recorded yet.
                      </td>
                    </tr>
                  ) : (
                    auditLogs.map((l) => (
                      <tr key={l.id}>
                        <td className="py-2.5 px-4 whitespace-nowrap text-zinc-400 num">
                          {l.createdAt.slice(0, 16).replace('T', ' ')}
                        </td>
                        <td className="py-2.5 px-3">
                          <Badge variant="secondary" className="text-[10px]">{l.action}</Badge>
                        </td>
                        <td className="py-2.5 px-3 text-zinc-200">{l.actorName}</td>
                        <td className="py-2.5 px-4 text-zinc-400">
                          {l.targetLabel ? `${l.targetLabel} — ` : ''}
                          {l.details || '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 4B: Firebase Usage */}
        <TabsContent value="storage" className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-white">Firebase Data &amp; Storage Usage</h2>
              <p className="text-xs text-zinc-400">
                Measured strictly by document counts &amp; byte sizes — private trade contents are never read or returned
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={loadStorage} disabled={loadingStorage}>
              <RefreshCw className={cn('h-3.5 w-3.5', loadingStorage && 'animate-spin')} />
              {loadingStorage ? 'Measuring...' : 'Refresh Usage'}
            </Button>
          </div>

          {storageUsage && (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Card>
                  <CardHeader>
                    <CardTitle>Cloud Firestore Database</CardTitle>
                    <CardDescription>
                      {storageUsage.totals.totalDocs.toLocaleString()} documents (incl. {storageUsage.totals.auditDocs} audit logs)
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-2.5">
                    <div className="flex items-baseline justify-between">
                      <span className="text-2xl font-bold text-emerald-400 num">
                        {formatBytes(storageUsage.totals.totalFirestoreBytes)}
                      </span>
                      <span className="text-xs text-zinc-500">
                        of 1 GB free tier ({((storageUsage.totals.totalFirestoreBytes / storageUsage.totals.firestoreFreeLimitBytes) * 100).toFixed(4)}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-white/[0.06] overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 rounded-full transition-all"
                        style={{
                          width: `${Math.max(1, Math.min(100, (storageUsage.totals.totalFirestoreBytes / storageUsage.totals.firestoreFreeLimitBytes) * 100))}%`,
                        }}
                      />
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Firebase Storage (Screenshots &amp; Docs)</CardTitle>
                    <CardDescription>
                      {storageUsage.totals.storageAvailable
                        ? `${storageUsage.totals.totalStorageFiles} uploaded file(s)`
                        : 'Storage bucket not initialized or unavailable'}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-2.5">
                    <div className="flex items-baseline justify-between">
                      <span className="text-2xl font-bold text-sky-400 num">
                        {formatBytes(storageUsage.totals.totalStorageBytes)}
                      </span>
                      <span className="text-xs text-zinc-500">
                        of 5 GB free tier ({((storageUsage.totals.totalStorageBytes / storageUsage.totals.storageFreeLimitBytes) * 100).toFixed(4)}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-white/[0.06] overflow-hidden">
                      <div
                        className="h-full bg-sky-500 rounded-full transition-all"
                        style={{
                          width: `${storageUsage.totals.totalStorageBytes > 0 ? Math.max(1, Math.min(100, (storageUsage.totals.totalStorageBytes / storageUsage.totals.storageFreeLimitBytes) * 100)) : 0}%`,
                        }}
                      />
                    </div>
                  </CardContent>
                </Card>
              </div>

              <Card>
                <CardHeader>
                  <CardTitle>Space Used Per Workspace</CardTitle>
                  <CardDescription>Exact serialized byte sizes grouped by account</CardDescription>
                </CardHeader>
                <CardContent className="p-0 overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-y border-white/[0.06] text-[10px] uppercase text-zinc-500">
                        <th className="py-2.5 px-4 text-left">Account</th>
                        <th className="py-2.5 px-3 text-left">Role</th>
                        <th className="py-2.5 px-3 text-right">Docs</th>
                        <th className="py-2.5 px-3 text-right">Firestore</th>
                        <th className="py-2.5 px-3 text-right">Files</th>
                        <th className="py-2.5 px-3 text-right">Storage</th>
                        <th className="py-2.5 px-4 text-right">Total Used</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.05]">
                      {storageUsage.workspaces.map((ws) => {
                        const combined = ws.firestoreBytes + ws.storageBytes;
                        return (
                          <tr key={ws.workspaceId}>
                            <td className="py-2.5 px-4">
                              <div className="font-medium text-zinc-100">{ws.ownerName}</div>
                              <div className="text-[10px] text-zinc-500 num">{ws.ownerContact}</div>
                            </td>
                            <td className="py-2.5 px-3">
                              <Badge variant={ws.role === 'owner' ? 'default' : 'secondary'} className="uppercase text-[9px]">
                                {ws.role}
                              </Badge>
                            </td>
                            <td className="py-2.5 px-3 text-right num text-zinc-300">{ws.docCount}</td>
                            <td className="py-2.5 px-3 text-right num text-emerald-400 font-medium">
                              {formatBytes(ws.firestoreBytes)}
                            </td>
                            <td className="py-2.5 px-3 text-right num text-zinc-400">{ws.storageFiles}</td>
                            <td className="py-2.5 px-3 text-right num text-sky-400">
                              {formatBytes(ws.storageBytes)}
                            </td>
                            <td className="py-2.5 px-4 text-right num font-semibold text-white">
                              {formatBytes(combined)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </CardContent>
              </Card>
            </>
          )}
        </TabsContent>

        {/* TAB 5: Owner Account */}
        <TabsContent value="account" className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle>Owner Profile</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={saveOwnerProfile} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Display Name</Label>
                  <Input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} required />
                </div>
                <div className="space-y-1.5">
                  <Label>Email</Label>
                  <Input type="email" value={ownerEmail} onChange={(e) => setOwnerEmail(e.target.value)} />
                </div>
                <div>
                  <Button type="submit" size="sm">
                    <Save className="h-3.5 w-3.5" /> Save Profile
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <Card>
              <CardHeader>
                <CardTitle>Change Owner Password</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={changeOwnerPassword} className="space-y-3">
                  <Input type="password" placeholder="Current password" value={curPass} onChange={(e) => setCurPass(e.target.value)} required />
                  <Input type="password" minLength={6} placeholder="New password (min 6 chars)" value={newPass} onChange={(e) => setNewPass(e.target.value)} required />
                  <Button type="submit" size="sm">Update Password</Button>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Change Mobile Number</CardTitle>
                <CardDescription>Current: {currentUser?.phone}</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={changeOwnerPhone} className="space-y-3">
                  <Input type="password" placeholder="Current password" value={phonePass} onChange={(e) => setPhonePass(e.target.value)} required />
                  <Input type="tel" placeholder="New mobile number" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} required />
                  <Button type="submit" size="sm">Update Mobile</Button>
                </form>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>

      {/* Create User Modal */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Create User / Workspace</DialogTitle>
            <DialogDescription>Create an independent account or add a sub-user inside an existing workspace</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateUser} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label>Target Workspace</Label>
              <SelectNative value={cWorkspace} onChange={(e) => setCWorkspace(e.target.value)}>
                <option value="__NEW__">New Independent Account (Own Workspace)</option>
                {(data?.workspaces ?? []).map((ws) =>
                  ws.owner ? (
                    <option key={ws.workspaceId} value={ws.workspaceId}>
                      Sub-user under {ws.owner.displayName} ({ws.owner.phone || ws.owner.email})
                    </option>
                  ) : null,
                )}
              </SelectNative>
            </div>
            <Input placeholder="Full Name" value={cName} onChange={(e) => setCName(e.target.value)} required />
            <Input placeholder="Mobile Number" value={cPhone} onChange={(e) => setCPhone(e.target.value)} required />
            <Input type="email" placeholder="Email (Optional)" value={cEmail} onChange={(e) => setCEmail(e.target.value)} />
            <Input type="password" minLength={6} placeholder="Initial Password (min 6 chars)" value={cPass} onChange={(e) => setCPass(e.target.value)} required />
            {cWorkspace !== '__NEW__' && (
              <SelectNative value={cRole} onChange={(e) => setCRole(e.target.value as UserRole)}>
                <option value="trader">Trader / User</option>
                <option value="viewer">Read-only Viewer</option>
                <option value="admin">Admin</option>
              </SelectNative>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={creating}>
                {creating ? 'Creating...' : 'Create Account'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit User Modal */}
      <Dialog open={Boolean(editUser)} onOpenChange={(o) => !o && setEditUser(null)}>
        <DialogContent className="max-w-md">
          {editUser && (
            <>
              <DialogHeader>
                <DialogTitle>Edit Account — {editUser.displayName}</DialogTitle>
                <DialogDescription>{editUser.phone || editUser.email}</DialogDescription>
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
