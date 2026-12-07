import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, CheckCircle2, KeyRound, LogOut, Radio } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { slugify } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { useToast } from '@/components/ui/Toast';

export function OnboardingPage() {
  const { user, pendingInvitations, memberships, refreshAuthData, setActiveOrgId, signOut } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [orgName, setOrgName] = useState('');
  const [orgDesc, setOrgDesc] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [creating, setCreating] = useState(false);
  const [joining, setJoining] = useState(false);

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = orgName.trim();
    if (!trimmedName || !user) return;
    setCreating(true);
    try {
      // Prevent duplicate org creation if user already belongs to one with this name
      const existing = memberships.find(
        (m) => m.organizations?.name?.trim().toLowerCase() === trimmedName.toLowerCase()
      );
      if (existing) {
        setActiveOrgId(existing.organization_id);
        toast({ title: 'Organization selected', description: trimmedName, variant: 'success' });
        navigate(existing.role === 'ADMIN' ? '/admin' : '/responder', { replace: true });
        return;
      }

      const slug = `${slugify(trimmedName)}-${Math.random().toString(36).slice(2, 6)}`;
      const { data: orgData, error: rpcError } = await supabase.rpc('create_organization_with_admin', {
        p_name: trimmedName,
        p_slug: slug,
        p_description: orgDesc.trim() || null,
        p_logo_url: null,
      });
      if (rpcError) {
        console.error('create_organization_with_admin RPC error:', rpcError);
        throw new Error(`[${rpcError.code ?? 'RPC_ERROR'}] ${rpcError.message}`);
      }
      if (!orgData?.id) {
        throw new Error('create_organization_with_admin returned no organization ID');
      }

      // Verify ADMIN membership is readable for this user
      const { data: verifiedMember, error: verifyError } = await supabase
        .from('organization_members')
        .select('id, organization_id, role, status')
        .eq('organization_id', orgData.id)
        .eq('user_id', user.id)
        .eq('status', 'ACTIVE')
        .maybeSingle();

      if (verifyError) {
        console.error('Membership verification error:', verifyError);
        throw new Error(`[${verifyError.code ?? 'RLS_ERROR'}] ${verifyError.message}`);
      }
      if (!verifiedMember) {
        throw new Error(
          'Organization was created, but ADMIN membership row is not readable by this user. Apply supabase/migrations/002_fix_org_creation_and_rls.sql.'
        );
      }

      setActiveOrgId(orgData.id);
      const updatedMemberships = await refreshAuthData();
      const hasOrg = updatedMemberships.some((m) => m.organization_id === orgData.id);
      if (!hasOrg) {
        throw new Error('Membership verified, but AuthContext state did not include the organization.');
      }

      toast({ title: 'Organization created', description: `${trimmedName} is ready.`, variant: 'success' });
      navigate('/admin', { replace: true });
    } catch (err: unknown) {
      console.error('Organization creation failed:', err);
      toast({
        title: 'Failed to create organization',
        description: err instanceof Error ? err.message : 'Unknown error',
        variant: 'error',
      });
    } finally {
      setCreating(false);
    }
  };

  const handleAcceptInvite = async (code: string) => {
    const trimmed = code.trim();
    if (!trimmed) return;
    setJoining(true);
    try {
      const { data, error } = await supabase.rpc('accept_invitation', {
        p_invite_code: trimmed,
      });
      if (error) throw error;
      if (data?.organization_id) setActiveOrgId(data.organization_id);
      await refreshAuthData();
      toast({ title: 'Invitation accepted', description: 'You have joined the organization.', variant: 'success' });
      navigate(data?.role === 'ADMIN' ? '/admin' : '/responder', { replace: true });
    } catch (err: unknown) {
      toast({
        title: 'Could not accept invitation',
        description: err instanceof Error ? err.message : 'Invalid or mismatched email',
        variant: 'error',
      });
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B1020] bg-grid-subtle p-6">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex items-center justify-between border-b border-slate-800/80 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-indigo-500/40 bg-indigo-600/20 text-indigo-400">
              <Radio className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-white">SamparkX Workspace Setup</h1>
              <p className="text-xs text-slate-400">Signed in as {user?.email}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {memberships.length > 0 && (
              <Button variant="secondary" size="sm" onClick={() => navigate('/')}>
                Back to Dashboard
              </Button>
            )}
            <Button variant="ghost" size="sm" onClick={signOut}>
              <LogOut className="h-3.5 w-3.5" /> Sign Out
            </Button>
          </div>
        </div>

        {/* Pending Invitations matched by email */}
        {pendingInvitations.length > 0 && (
          <Card className="border-indigo-500/40 bg-indigo-950/20">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-indigo-300">
                <CheckCircle2 className="h-4 w-4" /> Pending Invitations for {user?.email}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {pendingInvitations.map((inv) => (
                <div
                  key={inv.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-slate-800 bg-[#111827] p-4"
                >
                  <div>
                    <p className="text-sm font-semibold text-white">
                      {inv.organizations?.name ?? 'Organization'}
                    </p>
                    <p className="text-xs text-slate-400">
                      Role: <span className="text-indigo-300 font-medium">{inv.role}</span> · Code:{' '}
                      <span className="font-mono text-slate-300">{inv.invite_code}</span>
                    </p>
                  </div>
                  <Button
                    size="sm"
                    loading={joining}
                    onClick={() => handleAcceptInvite(inv.invite_code)}
                  >
                    Accept &amp; Join
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Create Organization (Admin) */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-indigo-400" /> Create New Organization
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-slate-400 mb-4">
                Set up an independent command center. You will be assigned as the Organization Administrator.
              </p>
              <form onSubmit={handleCreateOrg} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Organization Name</label>
                  <input
                    type="text"
                    required
                    value={orgName}
                    onChange={(e) => setOrgName(e.target.value)}
                    placeholder="Metro Emergency Command"
                    className="w-full rounded-lg border border-slate-700/80 bg-[#0B1020] px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Description</label>
                  <textarea
                    rows={3}
                    value={orgDesc}
                    onChange={(e) => setOrgDesc(e.target.value)}
                    placeholder="Centralized operations and rapid response unit"
                    className="w-full rounded-lg border border-slate-700/80 bg-[#0B1020] px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <Button type="submit" loading={creating} className="w-full">
                  Create Organization
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Join with Invite Code (Responder) */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-emerald-400" /> Join via Invitation Code
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-slate-400 mb-4">
                Have an invitation code from your Control Room administrator? Enter it below to join as a Responder.
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAcceptInvite(inviteCode);
                }}
                className="space-y-4"
              >
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Invitation Code</label>
                  <input
                    type="text"
                    required
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value)}
                    placeholder="e.g. a1b2c3d4e5f60708"
                    className="w-full rounded-lg border border-slate-700/80 bg-[#0B1020] px-3 py-2 font-mono text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <Button type="submit" variant="secondary" loading={joining} className="w-full">
                  Join Organization
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
