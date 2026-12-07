import React, { useEffect, useState } from 'react';
import { Copy, MailPlus, Trash2, UserMinus, Users } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useAdminOrgData } from '@/hooks/useAdminOrgData';
import { DashboardLayout } from '@/layouts/DashboardLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { formatRelativeTime } from '@/lib/utils';

export function AdminTeamPage() {
  const { user, activeMembership, refreshAuthData } = useAuth();
  const { orgId, members, invitations, sseState, reload } = useAdminOrgData();
  const { toast } = useToast();

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviting, setInviting] = useState(false);
  const [confirmAction, setConfirmAction] = useState<
    | { kind: 'revoke'; id: string; label: string }
    | { kind: 'remove_member'; id: string; label: string }
    | null
  >(null);
  const [confirming, setConfirming] = useState(false);

  const org = activeMembership?.organizations;
  const [orgName, setOrgName] = useState(org?.name ?? '');
  const [orgDesc, setOrgDesc] = useState(org?.description ?? '');
  const [savingOrg, setSavingOrg] = useState(false);

  useEffect(() => {
    setOrgName(org?.name ?? '');
    setOrgDesc(org?.description ?? '');
  }, [org?.id, org?.name, org?.description]);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgId || !user || !inviteEmail.trim()) return;
    setInviting(true);
    try {
      const { data, error } = await supabase
        .from('organization_invitations')
        .insert({
          organization_id: orgId,
          email: inviteEmail.trim().toLowerCase(),
          role: 'RESPONDER',
          invited_by: user.id,
        })
        .select('*')
        .single();
      if (error) throw error;

      toast({
        title: 'Responder invitation created',
        description: `Code: ${data.invite_code} (share with ${inviteEmail.trim()})`,
        variant: 'success',
      });
      setInviteEmail('');
      reload();
    } catch (err: unknown) {
      toast({
        title: 'Invitation failed',
        description: err instanceof Error ? err.message : 'Unknown error',
        variant: 'error',
      });
    } finally {
      setInviting(false);
    }
  };

  const executeConfirmAction = async () => {
    if (!confirmAction) return;
    setConfirming(true);
    try {
      if (confirmAction.kind === 'revoke') {
        const { error } = await supabase
          .from('organization_invitations')
          .update({ status: 'REVOKED' })
          .eq('id', confirmAction.id);
        if (error) throw error;
        toast({ title: 'Invitation revoked', variant: 'info' });
      } else {
        const { error } = await supabase
          .from('organization_members')
          .update({ status: 'INACTIVE' })
          .eq('id', confirmAction.id);
        if (error) throw error;
        toast({ title: 'Member deactivated', description: confirmAction.label, variant: 'info' });
      }
      setConfirmAction(null);
      reload();
    } catch (err: unknown) {
      toast({
        title: 'Action failed',
        description: err instanceof Error ? err.message : 'Unknown error',
        variant: 'error',
      });
    } finally {
      setConfirming(false);
    }
  };

  const handleSaveOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgId) return;
    setSavingOrg(true);
    try {
      const { error } = await supabase
        .from('organizations')
        .update({ name: orgName.trim(), description: orgDesc.trim() || null })
        .eq('id', orgId);
      if (error) throw error;
      await refreshAuthData();
      toast({ title: 'Organization settings updated', variant: 'success' });
    } catch (err: unknown) {
      toast({
        title: 'Update failed',
        description: err instanceof Error ? err.message : 'Unknown error',
        variant: 'error',
      });
    } finally {
      setSavingOrg(false);
    }
  };

  const copyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    toast({ title: 'Invite code copied', description: code, variant: 'success' });
  };

  return (
    <DashboardLayout sseState={sseState}>
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold text-white">Team, Invitations &amp; Organization</h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Invite field responders, manage access codes, and configure organization details
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Invite Responder */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <MailPlus className="h-4 w-4 text-indigo-400" /> Invite Field Responder
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-xs text-slate-400">
                Enter the responder&apos;s email address. When they sign up or log in with that email, they can accept
                the invitation automatically or enter the generated invite code.
              </p>
              <form onSubmit={handleInvite} className="flex gap-2">
                <input
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="responder@samparkx.io"
                  className="flex-1 rounded-lg border border-slate-700/80 bg-[#0B1020] px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                />
                <Button type="submit" loading={inviting}>
                  Generate Invite
                </Button>
              </form>

              <div className="space-y-2 pt-2">
                <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Invitations ({invitations.length})
                </h4>
                {invitations.length === 0 ? (
                  <p className="text-xs text-slate-500">No invitations issued yet.</p>
                ) : (
                  invitations.map((inv) => (
                    <div
                      key={inv.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#0B1020]/70 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-slate-200">{inv.email}</p>
                        <p className="font-mono text-[11px] text-indigo-300">Code: {inv.invite_code}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge
                          className={
                            inv.status === 'PENDING'
                              ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                              : inv.status === 'ACCEPTED'
                              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                              : 'border-slate-700 bg-slate-800 text-slate-400'
                          }
                        >
                          {inv.status}
                        </Badge>
                        {inv.status === 'PENDING' && (
                          <>
                            <button
                              onClick={() => copyCode(inv.invite_code)}
                              title="Copy invite code"
                              className="p-1 text-slate-400 hover:text-white"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() =>
                                setConfirmAction({ kind: 'revoke', id: inv.id, label: inv.email })
                              }
                              title="Revoke invitation"
                              className="p-1 text-slate-400 hover:text-red-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>

          {/* Organization Settings */}
          <Card>
            <CardHeader>
              <CardTitle>Organization Settings</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveOrg} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Organization ID</label>
                  <input
                    type="text"
                    readOnly
                    value={orgId ?? ''}
                    className="w-full rounded-lg border border-slate-800 bg-[#0B1020] px-3 py-2 font-mono text-xs text-slate-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Name</label>
                  <input
                    type="text"
                    required
                    value={orgName}
                    onChange={(e) => setOrgName(e.target.value)}
                    className="w-full rounded-lg border border-slate-700/80 bg-[#0B1020] px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Description</label>
                  <textarea
                    rows={3}
                    value={orgDesc}
                    onChange={(e) => setOrgDesc(e.target.value)}
                    className="w-full rounded-lg border border-slate-700/80 bg-[#0B1020] px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <Button type="submit" loading={savingOrg}>
                  Save Settings
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>

        {/* Members Table */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-4 w-4 text-emerald-400" /> Organization Members ({members.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-slate-800/70">
            {members.map((m) => (
              <div key={m.id} className="flex items-center justify-between py-3 text-xs">
                <div>
                  <p className="font-semibold text-slate-100">{m.profiles?.full_name ?? m.profiles?.email}</p>
                  <p className="text-slate-400">{m.profiles?.email}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge
                    className={
                      m.role === 'ADMIN'
                        ? 'border-indigo-500/30 bg-indigo-500/15 text-indigo-300'
                        : 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                    }
                  >
                    {m.role}
                  </Badge>
                  <span className="text-[11px] text-slate-500">Joined {formatRelativeTime(m.joined_at)}</span>
                  {m.user_id !== user?.id && m.status === 'ACTIVE' && (
                    <button
                      onClick={() =>
                        setConfirmAction({
                          kind: 'remove_member',
                          id: m.id,
                          label: m.profiles?.full_name ?? m.profiles?.email ?? 'member',
                        })
                      }
                      title="Deactivate member"
                      className="p-1 text-slate-400 hover:text-red-400 transition-colors"
                    >
                      <UserMinus className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <Modal
        open={!!confirmAction}
        onClose={() => setConfirmAction(null)}
        title={confirmAction?.kind === 'revoke' ? 'Revoke Invitation' : 'Deactivate Member'}
        subtitle="This action takes effect immediately"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-300">
            Are you sure you want to{' '}
            {confirmAction?.kind === 'revoke' ? 'revoke the invitation for' : 'deactivate'}{' '}
            <span className="font-semibold text-white">{confirmAction?.label}</span>?
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setConfirmAction(null)}>
              Cancel
            </Button>
            <Button variant="danger" loading={confirming} onClick={executeConfirmAction}>
              Confirm
            </Button>
          </div>
        </div>
      </Modal>
    </DashboardLayout>
  );
}
