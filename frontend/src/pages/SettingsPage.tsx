import React, { useEffect, useState } from 'react';
import { Save, Download, UserPlus, Trash2, Shield, CheckCircle2, Pencil, Eye, EyeOff, Lock } from 'lucide-react';
import type { CurrencyCode, UserProfile, UserRole, UserSettings } from '@tradebook/shared';
import { EXCHANGE_OPTIONS, SEGMENT_OPTIONS } from '@tradebook/shared';
import { apiDownload, apiRequest } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SelectNative } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export const SettingsPage: React.FC = () => {
  const { user, settings, refreshProfile, refreshSettings, refreshBalance, logout } = useAuth();
  const isAdmin = user?.role === 'owner' || user?.role === 'admin';

  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // Profile
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [email, setEmail] = useState(user?.email || '');

  // Security
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [phoneCurrentPass, setPhoneCurrentPass] = useState('');
  const [newPhone, setNewPhone] = useState('');

  // Trading & Brokerage
  const [draft, setDraft] = useState<UserSettings | null>(settings);
  const [strategiesText, setStrategiesText] = useState(
    (settings?.strategies ?? []).join(', '),
  );

  // Admin Users
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [uName, setUName] = useState('');
  const [uPhone, setUPhone] = useState('');
  const [uPass, setUPass] = useState('');
  const [uRole, setURole] = useState<UserRole>('trader');

  // Edit User Dialog
  const [editUser, setEditUser] = useState<UserProfile | null>(null);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('trader');
  const [editStatus, setEditStatus] = useState<'active' | 'disabled' | 'invited'>('active');
  const [editNewPassword, setEditNewPassword] = useState('');
  const [showEditPassword, setShowEditPassword] = useState(false);
  const [savingUser, setSavingUser] = useState(false);

  useEffect(() => {
    setDraft(settings);
    setStrategiesText((settings?.strategies ?? []).join(', '));
  }, [settings]);

  const loadUsers = async () => {
    if (!isAdmin) return;
    const res = await apiRequest<{ users: UserProfile[] }>('/api/admin/users');
    setUsers(res.users);
  };

  useEffect(() => {
    if (isAdmin) void loadUsers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin]);

  const flashSuccess = (m: string) => {
    setErr(null);
    setMsg(m);
    setTimeout(() => setMsg(null), 4000);
  };

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ displayName, email }),
      });
      await refreshProfile();
      flashSuccess('Profile updated.');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to update profile.');
    }
  };

  const saveSettings = async () => {
    if (!draft) return;
    try {
      const strategies = strategiesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      await apiRequest('/api/settings', {
        method: 'PUT',
        body: JSON.stringify({
          startingCapital: Number(draft.startingCapital) || 0,
          currency: draft.currency,
          timezone: draft.timezone,
          dailyRiskLimit: Number(draft.dailyRiskLimit) || 0,
          dailyProfitTarget: Number(draft.dailyProfitTarget) || 0,
          maxTradesPerDay: Number(draft.maxTradesPerDay) || 6,
          defaultExchange: draft.defaultExchange,
          defaultSegment: draft.defaultSegment,
          defaultBrokerage: draft.defaultBrokerage,
          strategies,
          notifications: draft.notifications,
        }),
      });
      await Promise.all([refreshSettings(), refreshBalance()]);
      flashSuccess('Trading preferences and brokerage schedule saved.');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to save settings.');
    }
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      flashSuccess('Password changed. Signing out for security...');
      setTimeout(() => void logout(), 1200);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Password change failed.');
    }
  };

  const changePhone = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/auth/change-phone', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: phoneCurrentPass, newPhone }),
      });
      setPhoneCurrentPass('');
      setNewPhone('');
      await refreshProfile();
      flashSuccess('Mobile number updated.');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to change mobile number.');
    }
  };

  const createUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          displayName: uName,
          phone: uPhone,
          password: uPass,
          role: uRole,
        }),
      });
      setUName('');
      setUPhone('');
      setUPass('');
      await loadUsers();
      flashSuccess('User account created.');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Could not create user.');
    }
  };

  const openEditUser = (u: UserProfile) => {
    setEditUser(u);
    setEditName(u.displayName);
    setEditEmail(u.email || '');
    setEditRole(u.role);
    setEditStatus(u.status);
    setEditNewPassword('');
    setShowEditPassword(false);
  };

  const handleSaveEditUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editUser) return;
    setSavingUser(true);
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
      setEditNewPassword('');
      await loadUsers();
      flashSuccess(
        editNewPassword.trim().length > 0
          ? 'User updated and password reset successfully.'
          : 'User updated successfully.',
      );
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Could not update user.');
    } finally {
      setSavingUser(false);
    }
  };

  const toggleUserStatus = async (u: UserProfile) => {
    const nextStatus = u.status === 'active' ? 'disabled' : 'active';
    await apiRequest(`/api/admin/users/${u.uid}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: nextStatus }),
    });
    await loadUsers();
  };

  const deleteUser = async (uid: string) => {
    await apiRequest(`/api/admin/users/${uid}`, { method: 'DELETE' });
    await loadUsers();
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">Settings</h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Account, capital, brokerage schedule, notifications, backup, and user roles
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            apiDownload('/api/settings/export', `zahid-tradebook-backup-${new Date().toISOString().slice(0, 10)}.json`)
          }
        >
          <Download className="h-3.5 w-3.5" /> Export Backup JSON
        </Button>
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

      <Tabs defaultValue="trading">
        <TabsList>
          <TabsTrigger value="trading">Capital & Preferences</TabsTrigger>
          <TabsTrigger value="brokerage">Brokerage</TabsTrigger>
          <TabsTrigger value="notifications">Notifications</TabsTrigger>
          <TabsTrigger value="profile">Profile & Security</TabsTrigger>
          {isAdmin && <TabsTrigger value="users">User Management</TabsTrigger>}
        </TabsList>

        <TabsContent value="trading">
          {draft && (
            <Card>
              <CardHeader>
                <CardTitle>Trading Capital & Defaults</CardTitle>
                <CardDescription>Used for equity curve, drawdown, and risk alerts</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <Label>Starting Capital</Label>
                    <Input
                      type="number"
                      step="any"
                      value={draft.startingCapital}
                      onChange={(e) => setDraft({ ...draft, startingCapital: Number(e.target.value) || 0 })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Currency</Label>
                    <SelectNative
                      value={draft.currency}
                      onChange={(e) => setDraft({ ...draft, currency: e.target.value as CurrencyCode })}
                    >
                      <option value="INR">INR (₹)</option>
                      <option value="USD">USD ($)</option>
                      <option value="EUR">EUR (€)</option>
                      <option value="GBP">GBP (£)</option>
                      <option value="AED">AED</option>
                    </SelectNative>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Timezone</Label>
                    <Input
                      value={draft.timezone}
                      onChange={(e) => setDraft({ ...draft, timezone: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Daily Risk Limit</Label>
                    <Input
                      type="number"
                      step="any"
                      value={draft.dailyRiskLimit}
                      onChange={(e) => setDraft({ ...draft, dailyRiskLimit: Number(e.target.value) || 0 })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Daily Profit Target</Label>
                    <Input
                      type="number"
                      step="any"
                      value={draft.dailyProfitTarget}
                      onChange={(e) => setDraft({ ...draft, dailyProfitTarget: Number(e.target.value) || 0 })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Max Trades Per Day</Label>
                    <Input
                      type="number"
                      min="1"
                      value={draft.maxTradesPerDay}
                      onChange={(e) => setDraft({ ...draft, maxTradesPerDay: Number(e.target.value) || 6 })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Default Exchange</Label>
                    <SelectNative
                      value={draft.defaultExchange}
                      onChange={(e) => setDraft({ ...draft, defaultExchange: e.target.value as UserSettings['defaultExchange'] })}
                    >
                      {EXCHANGE_OPTIONS.map((ex) => (
                        <option key={ex} value={ex}>{ex}</option>
                      ))}
                    </SelectNative>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Default Segment</Label>
                    <SelectNative
                      value={draft.defaultSegment}
                      onChange={(e) => setDraft({ ...draft, defaultSegment: e.target.value as UserSettings['defaultSegment'] })}
                    >
                      {SEGMENT_OPTIONS.map((seg) => (
                        <option key={seg} value={seg}>{seg}</option>
                      ))}
                    </SelectNative>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label>Trading Strategies (comma-separated)</Label>
                  <Input
                    value={strategiesText}
                    onChange={(e) => setStrategiesText(e.target.value)}
                  />
                </div>
                <Button size="sm" onClick={saveSettings}>
                  <Save className="h-3.5 w-3.5" /> Save Preferences
                </Button>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="brokerage">
          {draft && (
            <Card>
              <CardHeader>
                <CardTitle>Brokerage & Transaction Charges</CardTitle>
                <CardDescription>Configure your broker schedule for automatic P/L deductions</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <label className="flex items-center gap-3 text-xs text-zinc-200">
                  <Switch
                    checked={draft.defaultBrokerage.autoCalculate}
                    onCheckedChange={(v) =>
                      setDraft({
                        ...draft,
                        defaultBrokerage: { ...draft.defaultBrokerage, autoCalculate: v },
                      })
                    }
                  />
                  Auto-calculate charges by default in Add Trade
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <Label>Mode</Label>
                    <SelectNative
                      value={draft.defaultBrokerage.mode}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          defaultBrokerage: {
                            ...draft.defaultBrokerage,
                            mode: e.target.value as UserSettings['defaultBrokerage']['mode'],
                          },
                        })
                      }
                    >
                      <option value="flat_per_order">Flat per Order</option>
                      <option value="percentage">Percentage of Turnover</option>
                      <option value="per_lot">Per Lot</option>
                      <option value="manual">Manual Entry</option>
                    </SelectNative>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Flat Fee / Order</Label>
                    <Input
                      type="number"
                      step="any"
                      value={draft.defaultBrokerage.flatPerOrder}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          defaultBrokerage: { ...draft.defaultBrokerage, flatPerOrder: Number(e.target.value) || 0 },
                        })
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Per Lot Fee</Label>
                    <Input
                      type="number"
                      step="any"
                      value={draft.defaultBrokerage.perLotFee}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          defaultBrokerage: { ...draft.defaultBrokerage, perLotFee: Number(e.target.value) || 0 },
                        })
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>STT Rate (%)</Label>
                    <Input
                      type="number"
                      step="any"
                      value={draft.defaultBrokerage.sttRatePct}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          defaultBrokerage: { ...draft.defaultBrokerage, sttRatePct: Number(e.target.value) || 0 },
                        })
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Exchange Charge (%)</Label>
                    <Input
                      type="number"
                      step="any"
                      value={draft.defaultBrokerage.exchangeChargePct}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          defaultBrokerage: { ...draft.defaultBrokerage, exchangeChargePct: Number(e.target.value) || 0 },
                        })
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>GST (%)</Label>
                    <Input
                      type="number"
                      step="any"
                      value={draft.defaultBrokerage.gstPct}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          defaultBrokerage: { ...draft.defaultBrokerage, gstPct: Number(e.target.value) || 0 },
                        })
                      }
                    />
                  </div>
                </div>
                <Button size="sm" onClick={saveSettings}>
                  <Save className="h-3.5 w-3.5" /> Save Brokerage Schedule
                </Button>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="notifications">
          {draft && (
            <Card>
              <CardHeader>
                <CardTitle>Notification Automations</CardTitle>
                <CardDescription>
                  In-app alerts are active immediately. External channels stay inactive until configured.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {[
                  ['dailySummary', 'Daily trading summary'],
                  ['weeklySummary', 'Weekly performance summary'],
                  ['monthlySummary', 'Monthly performance summary'],
                  ['dailyLossLimitAlert', 'Daily loss limit reached alert'],
                  ['missingJournalReminder', 'Missing trading journal reminder'],
                  ['repeatedMistakeAlert', 'Repeated mistake detection alert'],
                  ['overtradingAlert', 'Overtrading activity warning'],
                ].map(([key, label]) => (
                  <label
                    key={key}
                    className="flex items-center justify-between rounded-lg bg-white/[0.03] px-4 py-3 text-xs text-zinc-200"
                  >
                    <span>{label}</span>
                    <Switch
                      checked={Boolean(draft.notifications[key as keyof UserSettings['notifications']])}
                      onCheckedChange={(v) =>
                        setDraft({
                          ...draft,
                          notifications: { ...draft.notifications, [key]: v },
                        })
                      }
                    />
                  </label>
                ))}
                <Button size="sm" onClick={saveSettings} className="mt-2">
                  <Save className="h-3.5 w-3.5" /> Save Notification Rules
                </Button>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="profile" className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle>Profile Details</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={saveProfile} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Display Name</Label>
                  <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} required />
                </div>
                <div className="space-y-1.5">
                  <Label>Email (Optional)</Label>
                  <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>
                <div>
                  <Button type="submit" size="sm">
                    <Save className="h-3.5 w-3.5" /> Update Profile
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <Card>
              <CardHeader>
                <CardTitle>Change Password</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={changePassword} className="space-y-3">
                  <div className="space-y-1.5">
                    <Label>Current Password</Label>
                    <Input type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required />
                  </div>
                  <div className="space-y-1.5">
                    <Label>New Password</Label>
                    <Input type="password" minLength={6} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required />
                  </div>
                  <Button type="submit" size="sm">Update Password</Button>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Change Mobile Number</CardTitle>
                <CardDescription>Current: {user?.phone}</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={changePhone} className="space-y-3">
                  <div className="space-y-1.5">
                    <Label>Current Password</Label>
                    <Input type="password" value={phoneCurrentPass} onChange={(e) => setPhoneCurrentPass(e.target.value)} required />
                  </div>
                  <div className="space-y-1.5">
                    <Label>New Mobile Number</Label>
                    <Input type="tel" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} required />
                  </div>
                  <Button type="submit" size="sm">Update Mobile</Button>
                </form>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {isAdmin && (
          <TabsContent value="users" className="space-y-5">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Shield className="h-4 w-4 text-emerald-400" /> Add User Account
                </CardTitle>
                <CardDescription>Every user receives completely isolated trading records</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={createUser} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  <Input placeholder="Full Name" value={uName} onChange={(e) => setUName(e.target.value)} required />
                  <Input placeholder="Mobile Number" value={uPhone} onChange={(e) => setUPhone(e.target.value)} required />
                  <Input type="password" placeholder="Temp Password" minLength={6} value={uPass} onChange={(e) => setUPass(e.target.value)} required />
                  <SelectNative value={uRole} onChange={(e) => setURole(e.target.value as UserRole)}>
                    <option value="trader">Trader / User</option>
                    <option value="viewer">Read-only Viewer</option>
                    {user?.role === 'owner' && <option value="admin">Admin</option>}
                  </SelectNative>
                  <Button type="submit" size="sm">
                    <UserPlus className="h-3.5 w-3.5" /> Add User
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Registered Users ({users.length})</CardTitle>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-y border-white/[0.06] text-[10px] uppercase text-zinc-500">
                      <th className="py-2.5 px-4 text-left">Name</th>
                      <th className="py-2.5 px-3 text-left">Mobile</th>
                      <th className="py-2.5 px-3 text-left">Role</th>
                      <th className="py-2.5 px-3 text-left">Status</th>
                      <th className="py-2.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {users.map((u) => (
                      <tr key={u.uid}>
                        <td className="py-2.5 px-4 font-medium text-zinc-100">{u.displayName}</td>
                        <td className="py-2.5 px-3 num text-zinc-300">{u.phone}</td>
                        <td className="py-2.5 px-3">
                          <Badge variant="default" className="uppercase text-[9px]">{u.role}</Badge>
                        </td>
                        <td className="py-2.5 px-3">
                          <Badge variant={u.status === 'active' ? 'default' : 'destructive'}>
                            {u.status}
                          </Badge>
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap space-x-1.5">
                          {u.role === 'owner' && user?.role !== 'owner' ? (
                            <Badge variant="warning" className="text-[10px]">
                              <Shield className="h-3 w-3 mr-1" /> Protected
                            </Badge>
                          ) : (
                            <>
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-7 px-2.5 text-[11px]"
                                onClick={() => openEditUser(u)}
                              >
                                <Pencil className="h-3 w-3" /> Edit
                              </Button>
                              {u.uid !== user?.uid && u.role !== 'owner' && (
                                <>
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    className="h-7 text-[11px]"
                                    onClick={() => toggleUserStatus(u)}
                                  >
                                    {u.status === 'active' ? 'Disable' : 'Enable'}
                                  </Button>
                                  <button
                                    type="button"
                                    onClick={() => deleteUser(u.uid)}
                                    className="text-zinc-500 hover:text-red-400 align-middle p-1"
                                    title="Delete user"
                                  >
                                    <Trash2 className="h-3.5 w-3.5 inline" />
                                  </button>
                                </>
                              )}
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </TabsContent>
        )}
      </Tabs>

      {/* Edit User Dialog (Admin/Owner) */}
      <Dialog open={Boolean(editUser)} onOpenChange={(o) => !o && setEditUser(null)}>
        <DialogContent className="max-w-md">
          {editUser && (
            <>
              <DialogHeader>
                <DialogTitle>Edit User — {editUser.displayName}</DialogTitle>
                <DialogDescription>Mobile: {editUser.phone}</DialogDescription>
              </DialogHeader>

              <form onSubmit={handleSaveEditUser} className="space-y-4">
                <div className="space-y-1.5">
                  <Label>Full Name</Label>
                  <Input
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    minLength={2}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label>Email (Optional)</Label>
                  <Input
                    type="email"
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    placeholder="user@example.com"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>Role</Label>
                    <SelectNative
                      value={editRole}
                      onChange={(e) => setEditRole(e.target.value as UserRole)}
                      disabled={editUser.role === 'owner' && user?.role !== 'owner'}
                    >
                      <option value="trader">Trader / User</option>
                      <option value="viewer">Read-only Viewer</option>
                      {user?.role === 'owner' && <option value="admin">Admin</option>}
                      {editUser.role === 'owner' && <option value="owner">Owner</option>}
                    </SelectNative>
                  </div>

                  <div className="space-y-1.5">
                    <Label>Status</Label>
                    <SelectNative
                      value={editStatus}
                      onChange={(e) =>
                        setEditStatus(e.target.value as 'active' | 'disabled' | 'invited')
                      }
                      disabled={editUser.uid === user?.uid}
                    >
                      <option value="active">Active</option>
                      <option value="disabled">Disabled</option>
                    </SelectNative>
                  </div>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-white/[0.07]">
                  <Label className="flex items-center gap-1.5">
                    <Lock className="h-3.5 w-3.5 text-emerald-400" /> Set New Password (Optional)
                  </Label>
                  <div className="relative">
                    <Input
                      type={showEditPassword ? 'text' : 'password'}
                      value={editNewPassword}
                      onChange={(e) => setEditNewPassword(e.target.value)}
                      minLength={6}
                      placeholder="Leave blank to keep current password"
                      className="pr-9"
                    />
                    <button
                      type="button"
                      onClick={() => setShowEditPassword((s) => !s)}
                      className="absolute right-3 top-2.5 text-zinc-500 hover:text-zinc-300"
                      aria-label={showEditPassword ? 'Hide password' : 'Show password'}
                    >
                      {showEditPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <p className="text-[11px] text-zinc-500 leading-relaxed">
                    For security, passwords are one-way encrypted (bcrypt) and cannot be viewed by anyone — enter a new password here to reset it.
                  </p>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setEditUser(null)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" size="sm" disabled={savingUser}>
                    <Save className="h-3.5 w-3.5" />
                    {savingUser ? 'Saving...' : 'Save Changes'}
                  </Button>
                </div>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};
