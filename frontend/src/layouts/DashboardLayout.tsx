import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Activity,
  Building2,
  CalendarDays,
  LogOut,
  Radio,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Users,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import type { SseConnectionState } from '@/services/realtimeApi';
import type { AvailabilityStatus } from '@/types';
import { cn } from '@/lib/utils';

interface DashboardLayoutProps {
  children: React.ReactNode;
  sseState: SseConnectionState;
}

export function DashboardLayout({ children, sseState }: DashboardLayoutProps) {
  const { profile, memberships, activeMembership, setActiveOrgId, updateAvailability, signOut } = useAuth();
  const location = useLocation();
  const isAdmin = activeMembership?.role === 'ADMIN';
  const org = activeMembership?.organizations;

  const navItems = isAdmin
    ? [
        { to: '/admin', label: 'Command Center', icon: Activity },
        { to: '/admin/events', label: 'Events', icon: CalendarDays },
        { to: '/admin/incidents', label: 'Incidents', icon: ShieldAlert },
        { to: '/admin/team', label: 'Team & Invites', icon: Users },
        { to: '/admin/network', label: 'TCP & Live Stream', icon: Terminal },
      ]
    : [
        { to: '/responder', label: 'Field Operations', icon: ShieldCheck },
        { to: '/responder/events', label: 'Assigned Events', icon: CalendarDays },
        { to: '/responder/history', label: 'Activity History', icon: Activity },
      ];

  const sseLabel =
    sseState === 'CONNECTED'
      ? 'Live Stream Active'
      : sseState === 'RECONNECTING'
      ? 'Reconnecting...'
      : sseState === 'CONNECTING'
      ? 'Connecting...'
      : 'Stream Offline';

  return (
    <div className="min-h-screen bg-[#0B1020] text-[#F8FAFC] flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="w-full lg:w-64 shrink-0 border-b lg:border-b-0 lg:border-r border-slate-800/80 bg-[#0E1528] flex flex-col">
        <div className="px-5 py-4 border-b border-slate-800/80 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-indigo-600/20 border border-indigo-500/40 flex items-center justify-center text-indigo-400">
              <Radio className="h-4 w-4" />
            </div>
            <div>
              <span className="text-sm font-bold tracking-tight text-white">SamparkX</span>
              <span className="block text-[10px] font-medium uppercase tracking-wider text-indigo-400">
                {isAdmin ? 'Control Room' : 'Field Ops'}
              </span>
            </div>
          </Link>
        </div>

        {/* Organization Switcher */}
        <div className="p-4 border-b border-slate-800/70">
          <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
            Organization
          </label>
          {memberships.length > 1 ? (
            <select
              value={activeMembership?.organization_id ?? ''}
              onChange={(e) => setActiveOrgId(e.target.value)}
              className="w-full rounded-lg border border-slate-700/70 bg-[#182235] px-2.5 py-2 text-xs font-medium text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
            >
              {memberships.map((m) => (
                <option key={m.organization_id} value={m.organization_id}>
                  {m.organizations?.name ?? 'Organization'} ({m.role})
                </option>
              ))}
            </select>
          ) : (
            <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-[#111827] px-3 py-2">
              <Building2 className="h-3.5 w-3.5 text-indigo-400 shrink-0" />
              <span className="truncate text-xs font-medium text-slate-200">
                {org?.name ?? 'No Organization'}
              </span>
            </div>
          )}
          <Link
            to="/onboarding"
            className="mt-2 inline-block text-[11px] font-medium text-indigo-400 hover:text-indigo-300"
          >
            + Create or join organization
          </Link>
        </div>

        {/* Navigation */}
        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  'flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors',
                  active
                    ? 'bg-indigo-600/15 text-indigo-300 border border-indigo-500/30'
                    : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-100 border border-transparent'
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* User Footer */}
        <div className="p-4 border-t border-slate-800/80 space-y-3">
          {!isAdmin && profile && (
            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                Field Availability
              </label>
              <select
                value={profile.availability_status}
                onChange={(e) => updateAvailability(e.target.value as AvailabilityStatus)}
                className="w-full rounded-lg border border-slate-700/70 bg-[#182235] px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
              >
                <option value="ONLINE">ONLINE — Ready for dispatch</option>
                <option value="BUSY">BUSY — On active task</option>
                <option value="OFFLINE">OFFLINE — Off duty</option>
              </select>
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-slate-200">{profile?.full_name ?? 'Operator'}</p>
              <p className="truncate text-[11px] text-slate-400">{profile?.email}</p>
            </div>
            <button
              onClick={signOut}
              title="Sign out"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-red-400 transition-colors"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Command Header */}
        <header className="h-14 border-b border-slate-800/80 bg-[#0E1528]/70 backdrop-blur-md px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-xs font-medium text-slate-400 hidden sm:inline">
              Every Incident. Every Responder. One Connected Command.
            </span>
          </div>
          <div className="flex items-center gap-3">
            <div
              className={cn(
                'inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-medium',
                sseState === 'CONNECTED'
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                  : sseState === 'RECONNECTING' || sseState === 'CONNECTING'
                  ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                  : 'border-slate-700 bg-slate-800/60 text-slate-400'
              )}
            >
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  sseState === 'CONNECTED'
                    ? 'bg-emerald-400 animate-pulse'
                    : sseState === 'RECONNECTING' || sseState === 'CONNECTING'
                    ? 'bg-amber-400 animate-pulse'
                    : 'bg-slate-500'
                )}
              />
              {sseLabel}
            </div>
          </div>
        </header>

        <main className="flex-1 p-6 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
