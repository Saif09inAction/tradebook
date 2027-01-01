import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import {
  LayoutDashboard,
  BookOpen,
  PlusCircle,
  Calendar,
  BarChart3,
  Brain,
  AlertTriangle,
  Eye,
  FileText,
  Settings,
  ChevronLeft,
  ChevronRight,
  Search,
  Bell,
  Wallet,
  LogOut,
  Menu,
  X,
  TrendingUp,
  CheckCheck,
  Sparkles,
  User,
} from 'lucide-react';
import type { AppNotification } from '@tradebook/shared';
import { useAuth } from '@/contexts/AuthContext';
import { apiRequest } from '@/lib/api';
import { cn, formatCurrency } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/journal', label: 'Trade Journal', icon: BookOpen },
  { to: '/add-trade', label: 'Add Trade', icon: PlusCircle },
  { to: '/calendar', label: 'Calendar', icon: Calendar },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/psychology', label: 'Trading Psychology', icon: Brain },
  { to: '/mistakes', label: 'Mistake Tracker', icon: AlertTriangle },
  { to: '/watchlist', label: 'Watchlist', icon: Eye },
  { to: '/reports', label: 'Reports', icon: FileText },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export const AppShell: React.FC = () => {
  const { user, settings, currentBalance, unreadNotifications, logout, refreshNotifications } =
    useAuth();
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const currency = settings?.currency ?? 'INR';

  const loadNotifications = async () => {
    try {
      const res = await apiRequest<{ notifications: AppNotification[] }>('/api/notifications');
      setNotifications(res.notifications);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (notifOpen) {
      void loadNotifications();
    }
  }, [notifOpen]);

  const handleMarkAllRead = async () => {
    try {
      await apiRequest('/api/notifications/read-all', { method: 'POST' });
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      await refreshNotifications();
    } catch {
      // ignore
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchTerm.trim()) {
      navigate(`/journal?search=${encodeURIComponent(searchTerm.trim())}`);
      setSearchTerm('');
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const renderSidebarLinks = (mobile = false) => (
    <nav className="flex-1 px-2.5 py-4 space-y-1 overflow-y-auto">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={() => mobile && setMobileOpen(false)}
            title={collapsed && !mobile ? item.label : undefined}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium transition-all duration-150',
                isActive
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/25 shadow-sm'
                  : 'text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-100 border border-transparent',
                collapsed && !mobile && 'justify-center px-2',
              )
            }
          >
            <Icon className="h-4 w-4 shrink-0" />
            {(!collapsed || mobile) && <span className="truncate">{item.label}</span>}
          </NavLink>
        );
      })}

      {/* Quick shortcut to AI Trading Insights */}
      {(!collapsed || mobile) && (
        <div className="pt-4 mt-4 border-t border-white/[0.06]">
          <NavLink
            to="/insights"
            onClick={() => mobile && setMobileOpen(false)}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium transition-all',
                isActive
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/25'
                  : 'text-emerald-400/90 hover:bg-emerald-500/10 border border-emerald-500/15',
              )
            }
          >
            <Sparkles className="h-4 w-4 shrink-0" />
            <span className="truncate">Trading Insights</span>
          </NavLink>
        </div>
      )}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-[#07080a] text-zinc-100">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden md:flex flex-col border-r border-white/[0.07] bg-[#0a0c10]/95 backdrop-blur-md transition-all duration-200 sticky top-0 h-screen z-30 no-print',
          collapsed ? 'w-[68px]' : 'w-[244px]',
        )}
      >
        {/* Brand */}
        <div className="flex items-center justify-between h-16 px-4 border-b border-white/[0.06]">
          <NavLink to="/" className="flex items-center gap-2.5 min-w-0">
            <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-emerald-400 to-emerald-600 flex items-center justify-center shrink-0 shadow-lg shadow-emerald-500/20">
              <TrendingUp className="h-4 w-4 text-zinc-950 stroke-[2.5]" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <div className="text-sm font-bold tracking-tight text-white truncate">
                  Zahid TradeBook
                </div>
                <div className="text-[10px] text-emerald-400/80 font-medium truncate">
                  Pro Trading Terminal
                </div>
              </div>
            )}
          </NavLink>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="h-6 w-6 rounded-md border border-white/10 bg-white/[0.03] flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/10 transition-colors shrink-0"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? (
              <ChevronRight className="h-3.5 w-3.5" />
            ) : (
              <ChevronLeft className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        {renderSidebarLinks(false)}

        {!collapsed && (
          <div className="p-3 border-t border-white/[0.06]">
            <p className="text-[10px] text-zinc-500 leading-relaxed text-center">
              Trade Smart. Track Everything.
              <br />
              Improve Every Day.
            </p>
          </div>
        )}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-[260px] bg-[#0a0c10] border-r border-white/10 flex flex-col h-full">
            <div className="flex items-center justify-between h-16 px-4 border-b border-white/[0.06]">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-emerald-400 to-emerald-600 flex items-center justify-center">
                  <TrendingUp className="h-4 w-4 text-zinc-950 stroke-[2.5]" />
                </div>
                <span className="text-sm font-bold text-white">Zahid TradeBook</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="p-1.5 text-zinc-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderSidebarLinks(true)}
          </aside>
        </div>
      )}

      {/* Main content area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Navigation */}
        <header className="sticky top-0 z-20 h-16 border-b border-white/[0.07] bg-[#090b0f]/90 backdrop-blur-md px-4 lg:px-6 flex items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="md:hidden p-2 rounded-lg text-zinc-300 hover:bg-white/[0.06]"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="hidden sm:flex flex-col">
              <span className="text-[11px] font-medium text-zinc-400">
                {format(new Date(), 'EEEE, dd MMMM yyyy')}
              </span>
            </div>

            <form onSubmit={handleSearch} className="hidden lg:flex items-center relative ml-4">
              <Search className="h-3.5 w-3.5 text-zinc-500 absolute left-3" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search symbol, strategy, notes..."
                className="h-8 w-[260px] rounded-lg border border-white/[0.08] bg-white/[0.03] pl-8 pr-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-500/50"
              />
            </form>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Account Balance Pill */}
            <div className="hidden sm:flex items-center gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/[0.06] px-3 py-1.5">
              <Wallet className="h-3.5 w-3.5 text-emerald-400" />
              <div className="leading-none">
                <div className="text-[9px] uppercase tracking-wider text-emerald-300/70">
                  Balance
                </div>
                <div className="text-xs font-semibold text-emerald-300 num">
                  {formatCurrency(currentBalance, currency)}
                </div>
              </div>
            </div>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setProfileOpen(false);
                }}
                className="relative h-9 w-9 rounded-lg border border-white/[0.08] bg-white/[0.03] flex items-center justify-center text-zinc-300 hover:bg-white/[0.07] transition-colors"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {unreadNotifications > 0 && (
                  <span className="absolute -top-1 -right-1 h-4 min-w-[16px] rounded-full bg-emerald-500 px-1 text-[10px] font-bold text-zinc-950 flex items-center justify-center">
                    {unreadNotifications > 9 ? '9+' : unreadNotifications}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-[320px] sm:w-[360px] rounded-xl border border-white/10 bg-[#10131a] shadow-2xl overflow-hidden z-40">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.07]">
                    <span className="text-xs font-semibold text-zinc-100">Notifications</span>
                    <button
                      type="button"
                      onClick={handleMarkAllRead}
                      className="text-[11px] text-emerald-400 hover:text-emerald-300 flex items-center gap-1"
                    >
                      <CheckCheck className="h-3 w-3" /> Mark all read
                    </button>
                  </div>
                  <div className="max-h-[340px] overflow-y-auto divide-y divide-white/[0.05]">
                    {notifications.length === 0 ? (
                      <p className="p-6 text-center text-xs text-zinc-500">
                        You are all caught up. Alerts for daily loss limits, overtrading, and repeated mistakes appear here.
                      </p>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={async () => {
                            if (!n.read) {
                              await apiRequest(`/api/notifications/${n.id}/read`, {
                                method: 'PATCH',
                              });
                              await refreshNotifications();
                              setNotifications((prev) =>
                                prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)),
                              );
                            }
                            setNotifOpen(false);
                            if (n.link) navigate(n.link);
                          }}
                          className={cn(
                            'w-full text-left p-3.5 hover:bg-white/[0.04] transition-colors',
                            !n.read && 'bg-emerald-500/[0.04]',
                          )}
                        >
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="text-xs font-medium text-zinc-100">{n.title}</span>
                            <Badge
                              variant={
                                n.severity === 'danger'
                                  ? 'destructive'
                                  : n.severity === 'warning'
                                    ? 'warning'
                                    : n.severity === 'success'
                                      ? 'default'
                                      : 'info'
                              }
                            >
                              {n.severity}
                            </Badge>
                          </div>
                          <p className="text-[11px] text-zinc-400 leading-relaxed">{n.message}</p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Profile Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((o) => !o);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2 py-1.5 hover:bg-white/[0.07] transition-colors"
              >
                <div className="h-6 w-6 rounded-full bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-[11px] font-bold text-emerald-300">
                  {user?.displayName?.[0]?.toUpperCase() || 'Z'}
                </div>
                <span className="hidden sm:inline text-xs font-medium text-zinc-200 max-w-[110px] truncate">
                  {user?.displayName || 'Zahid'}
                </span>
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-xl border border-white/10 bg-[#10131a] shadow-2xl p-2 z-40">
                  <div className="px-2.5 py-2 border-b border-white/[0.07] mb-1">
                    <div className="text-xs font-semibold text-zinc-100 truncate">
                      {user?.displayName}
                    </div>
                    <div className="text-[11px] text-zinc-400 num">{user?.phone}</div>
                    <Badge className="mt-1.5 uppercase text-[9px]">{user?.role}</Badge>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="w-full justify-start"
                    onClick={() => {
                      setProfileOpen(false);
                      navigate('/settings');
                    }}
                  >
                    <User className="h-3.5 w-3.5" /> Profile & Settings
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="w-full justify-start text-red-400 hover:text-red-300 hover:bg-red-500/10"
                    onClick={handleLogout}
                  >
                    <LogOut className="h-3.5 w-3.5" /> Sign Out
                  </Button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page body */}
        <main className="flex-1 p-4 md:p-6 max-w-[1600px] w-full mx-auto animate-fade-in">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
