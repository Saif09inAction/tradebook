import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Link2,
  RefreshCw,
  ShieldCheck,
  Trash2,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Zap,
  KeyRound,
} from 'lucide-react';
import type {
  BrokerConnectionPublic,
  BrokerId,
  BrokerSyncResult,
} from '@tradebook/shared';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { cn } from '@/lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface SupportedBroker {
  id: BrokerId;
  name: string;
  needsApiKey: boolean;
  needsClientId: boolean;
  docsUrl: string;
  cost: string;
  oauthSupported: boolean;
  oauthConfigured: boolean;
  callbackUrl: string;
}

interface BrokersResponse {
  supportedBrokers: SupportedBroker[];
  connections: BrokerConnectionPublic[];
}

export const BrokersPage: React.FC = () => {
  const { refreshBalance } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [catalog, setCatalog] = useState<SupportedBroker[]>([]);
  const [connections, setConnections] = useState<BrokerConnectionPublic[]>([]);
  const [loading, setLoading] = useState(true);

  const [activeBroker, setActiveBroker] = useState<SupportedBroker | null>(null);
  const [apiKey, setApiKey] = useState('');
  const [clientId, setClientId] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [sandbox, setSandbox] = useState(false);
  const [saving, setSaving] = useState(false);

  const [oauthStarting, setOauthStarting] = useState<BrokerId | null>(null);
  const [syncingBroker, setSyncingBroker] = useState<BrokerId | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<BrokersResponse>('/api/brokers');
      setCatalog(res.supportedBrokers);
      setConnections(res.connections);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to load brokers.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  // Read OAuth callback query params on return from broker login
  useEffect(() => {
    const connected = searchParams.get('connected');
    const oauthError = searchParams.get('oauth_error');
    if (connected) {
      setMsg(`${connected.toUpperCase()} verified and connected! Click Sync Now to import your executed trades.`);
      setErr(null);
      setSearchParams({}, { replace: true });
    } else if (oauthError) {
      setErr(oauthError);
      setMsg(null);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const connMap = new Map(connections.map((c) => [c.broker, c]));

  const handleStartOAuth = async (b: SupportedBroker) => {
    setOauthStarting(b.id);
    setErr(null);
    setMsg(null);
    try {
      const res = await apiRequest<{ authUrl: string }>(`/api/brokers/oauth/${b.id}/start`);
      window.location.href = res.authUrl;
    } catch (error) {
      setErr(error instanceof Error ? error.message : `Could not start ${b.name} login.`);
      setOauthStarting(null);
    }
  };

  const openManualConnect = (b: SupportedBroker) => {
    setActiveBroker(b);
    setApiKey('');
    setClientId('');
    setAccessToken('');
    setSandbox(false);
    setErr(null);
  };

  const handleConnectManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBroker) return;
    setSaving(true);
    setErr(null);
    setMsg(null);
    try {
      await apiRequest('/api/brokers/connect', {
        method: 'POST',
        body: JSON.stringify({
          broker: activeBroker.id,
          apiKey: apiKey.trim(),
          clientId: clientId.trim(),
          accessToken: accessToken.trim(),
          sandbox: activeBroker.id === 'dhan' ? sandbox : false,
        }),
      });
      setActiveBroker(null);
      setMsg(`${activeBroker.name} connected with AES-256-GCM encryption. Click Sync Now to import trades.`);
      await load();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Could not connect broker.');
    } finally {
      setSaving(false);
    }
  };

  const handleSync = async (broker: BrokerId, name: string) => {
    setSyncingBroker(broker);
    setErr(null);
    setMsg(null);
    try {
      const res = await apiRequest<{ result: BrokerSyncResult }>(`/api/brokers/${broker}/sync`, {
        method: 'POST',
      });
      const r = res.result;
      setMsg(
        `${name} synced: ${r.fillsFetched} fill(s) fetched → ${r.tradesImported} new trade(s) imported (${r.closedTradesCreated} closed, ${r.openTradesCreated} open), ${r.tradesSkippedDuplicate} duplicate(s) skipped.`,
      );
      await Promise.all([load(), refreshBalance()]);
    } catch (error) {
      setErr(error instanceof Error ? error.message : `Failed to sync ${name}.`);
      await load();
    } finally {
      setSyncingBroker(null);
    }
  };

  const handleDisconnect = async (broker: BrokerId, name: string) => {
    setErr(null);
    setMsg(null);
    try {
      await apiRequest(`/api/brokers/${broker}`, { method: 'DELETE' });
      setMsg(`${name} disconnected and encrypted tokens deleted.`);
      await load();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to disconnect.');
    }
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div>
        <h1 className="text-xl font-bold text-white flex items-center gap-2">
          <Link2 className="h-5 w-5 text-emerald-400" /> Connected Brokers
        </h1>
        <p className="text-xs text-zinc-400 mt-0.5">
          1-click official read-only broker verification &amp; automatic trade syncing
        </p>
      </div>

      {/* Security & SEBI Notice */}
      <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] px-4 py-3 text-xs text-emerald-200 flex items-start gap-2.5">
        <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p>
            <strong>Read-Only &amp; Encrypted:</strong> Sign in directly on your broker&apos;s official website (OTP/2FA). Tokens are encrypted server-side with <code className="font-mono">AES-256-GCM</code> — Trade Book <strong>never</strong> places orders or asks for your password/MPIN.
          </p>
          <p className="text-emerald-300/80 text-[11px]">
            Per SEBI rules, Indian brokers expire sessions every 24 hours — just tap <strong>Reconnect</strong> once a day to verify with OTP again.
          </p>
        </div>
      </div>

      {msg && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> {msg}
        </div>
      )}
      {err && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" /> {err}
        </div>
      )}

      {loading ? (
        <div className="p-8 text-center text-xs text-zinc-400">Loading supported brokers...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {catalog.map((b) => {
            const conn = connMap.get(b.id);
            const isSyncing = syncingBroker === b.id;
            const isStarting = oauthStarting === b.id;

            return (
              <Card key={b.id} className={cn('flex flex-col justify-between', conn && 'border-emerald-500/25')}>
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <CardTitle className="flex flex-wrap items-center gap-2">
                        {b.name}
                        <Badge variant={b.cost.startsWith('Free') ? 'default' : 'warning'} className="text-[10px]">
                          {b.cost}
                        </Badge>
                        {b.oauthConfigured && (
                          <Badge variant="info" className="text-[10px]">
                            <Zap className="h-2.5 w-2.5" /> 1-Click Ready
                          </Badge>
                        )}
                      </CardTitle>
                      <CardDescription className="mt-1">
                        {conn ? `Connected (${conn.clientIdMasked})` : 'Not connected yet'}
                      </CardDescription>
                    </div>
                    {conn && (
                      <Badge
                        variant={
                          conn.status === 'connected'
                            ? 'default'
                            : conn.status === 'expired'
                              ? 'warning'
                              : 'destructive'
                        }
                      >
                        {conn.status}
                      </Badge>
                    )}
                  </div>
                </CardHeader>

                <CardContent className="space-y-3 text-xs">
                  {conn?.lastSyncedAt && (
                    <div className="text-[11px] text-zinc-400">
                      Last synced: {conn.lastSyncedAt.slice(0, 16).replace('T', ' ')} UTC ·{' '}
                      <span className="text-emerald-400 font-medium">{conn.lastSyncCount ?? 0} imported</span>
                    </div>
                  )}
                  {conn?.lastSyncError && (
                    <p className="text-[11px] text-amber-300 bg-amber-500/10 rounded-lg px-2.5 py-1.5 border border-amber-500/20">
                      {conn.lastSyncError}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {conn ? (
                      <>
                        <Button size="sm" disabled={isSyncing} onClick={() => handleSync(b.id, b.name)}>
                          <RefreshCw className={cn('h-3.5 w-3.5', isSyncing && 'animate-spin')} />
                          {isSyncing ? 'Syncing...' : 'Sync Now'}
                        </Button>
                        {b.oauthConfigured ? (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={isStarting}
                            onClick={() => handleStartOAuth(b)}
                          >
                            <Zap className="h-3.5 w-3.5 text-emerald-400" /> Reconnect
                          </Button>
                        ) : (
                          <Button variant="outline" size="sm" onClick={() => openManualConnect(b)}>
                            Update Token
                          </Button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDisconnect(b.id, b.name)}
                          className="p-2 rounded-lg text-zinc-500 hover:text-red-400 hover:bg-red-500/10"
                          title="Disconnect broker"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    ) : b.oauthConfigured ? (
                      <>
                        <Button size="sm" disabled={isStarting} onClick={() => handleStartOAuth(b)}>
                          {isStarting ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Zap className="h-3.5 w-3.5" />
                          )}
                          {isStarting ? 'Redirecting...' : `Connect with ${b.name}`}
                        </Button>
                        <button
                          type="button"
                          onClick={() => openManualConnect(b)}
                          className="text-[11px] text-zinc-400 hover:text-zinc-200 underline underline-offset-2"
                        >
                          Use token
                        </button>
                      </>
                    ) : (
                      <Button size="sm" variant="outline" onClick={() => openManualConnect(b)}>
                        <KeyRound className="h-3.5 w-3.5" /> Connect {b.name}
                      </Button>
                    )}

                    <a
                      href={b.docsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="ml-auto text-[11px] text-zinc-500 hover:text-emerald-400 inline-flex items-center gap-1"
                    >
                      Docs <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>

                  {b.oauthSupported && !b.oauthConfigured && (
                    <p className="text-[10px] text-zinc-500 pt-1 border-t border-white/[0.05]">
                      1-click login becomes active once the platform owner adds {b.name} app keys on Render (redirect URI:{' '}
                      <code className="font-mono text-zinc-400 break-all">{b.callbackUrl}</code>).
                    </p>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Manual Token Fallback Dialog */}
      <Dialog open={Boolean(activeBroker)} onOpenChange={(o) => !o && setActiveBroker(null)}>
        <DialogContent className="max-w-md">
          {activeBroker && (
            <>
              <DialogHeader>
                <DialogTitle>Connect {activeBroker.name} (Manual Token)</DialogTitle>
                <DialogDescription>
                  Generate a read-only access token from your {activeBroker.name} developer portal. Never enter your login password or MPIN.
                </DialogDescription>
              </DialogHeader>

              <form onSubmit={handleConnectManual} className="space-y-3.5">
                {activeBroker.id === 'dhan' && (
                  <label className="flex items-center gap-2 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-xs text-zinc-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sandbox}
                      onChange={(e) => setSandbox(e.target.checked)}
                      className="h-3.5 w-3.5 accent-emerald-500"
                    />
                    <span>Use DhanHQ Sandbox (<code className="font-mono text-[10px] text-emerald-400">cloud.dhanhq.co</code>)</span>
                  </label>
                )}
                {activeBroker.needsClientId && (
                  <div className="space-y-1.5">
                    <Label>Client ID {activeBroker.id === 'dhan' && sandbox ? '(Optional in Sandbox)' : '*'}</Label>
                    <Input
                      placeholder="Your broker Client ID"
                      value={clientId}
                      onChange={(e) => setClientId(e.target.value)}
                      required={!(activeBroker.id === 'dhan' && sandbox)}
                    />
                  </div>
                )}
                {activeBroker.needsApiKey && (
                  <div className="space-y-1.5">
                    <Label>{activeBroker.id === 'fyers' ? 'App ID *' : 'API Key *'}</Label>
                    <Input
                      placeholder="Paste your API Key / App ID"
                      value={apiKey}
                      onChange={(e) => setApiKey(e.target.value)}
                      required
                    />
                  </div>
                )}
                <div className="space-y-1.5">
                  <Label>Read-Only Access Token *</Label>
                  <Input
                    type="password"
                    placeholder="Paste today's access token"
                    value={accessToken}
                    onChange={(e) => setAccessToken(e.target.value)}
                    required
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => setActiveBroker(null)}>
                    Cancel
                  </Button>
                  <Button type="submit" size="sm" disabled={saving}>
                    {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5" />}
                    {saving ? 'Encrypting...' : 'Save Securely'}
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
