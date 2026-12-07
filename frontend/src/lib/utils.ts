import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { EventStatus, IncidentSeverity, IncidentStatus } from '@/types';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export function formatRelativeTime(isoDate: string): string {
  const diffMs = Date.now() - new Date(isoDate).getTime();
  const sec = Math.floor(diffMs / 1000);
  if (sec < 10) return 'just now';
  if (sec < 60) return `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const days = Math.floor(hr / 24);
  return `${days}d ago`;
}

export function formatDateTime(isoDate: string): string {
  return new Date(isoDate).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const SEVERITY_STYLES: Record<IncidentSeverity, { badge: string; dot: string; label: string }> = {
  CRITICAL: {
    badge: 'bg-red-500/15 text-red-400 border-red-500/30',
    dot: 'bg-red-500',
    label: 'Critical',
  },
  HIGH: {
    badge: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    dot: 'bg-amber-500',
    label: 'High',
  },
  MEDIUM: {
    badge: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30',
    dot: 'bg-indigo-400',
    label: 'Medium',
  },
  LOW: {
    badge: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
    dot: 'bg-slate-400',
    label: 'Low',
  },
};

export const INCIDENT_STATUS_STYLES: Record<IncidentStatus, { badge: string; label: string }> = {
  REPORTED: { badge: 'bg-slate-500/15 text-slate-300 border-slate-500/30', label: 'Reported' },
  ASSIGNED: { badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30', label: 'Assigned' },
  ACCEPTED: { badge: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30', label: 'Accepted' },
  EN_ROUTE: { badge: 'bg-sky-500/15 text-sky-300 border-sky-500/30', label: 'En Route' },
  ON_SITE: { badge: 'bg-violet-500/15 text-violet-300 border-violet-500/30', label: 'On Site' },
  IN_PROGRESS: { badge: 'bg-blue-500/15 text-blue-300 border-blue-500/30', label: 'In Progress' },
  RESOLVED: { badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30', label: 'Resolved' },
  CLOSED: { badge: 'bg-zinc-500/15 text-zinc-400 border-zinc-500/30', label: 'Closed' },
};

export const EVENT_STATUS_STYLES: Record<EventStatus, { badge: string; label: string }> = {
  PLANNED: { badge: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30', label: 'Planned' },
  ACTIVE: { badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30', label: 'Active' },
  COMPLETED: { badge: 'bg-slate-500/15 text-slate-300 border-slate-500/30', label: 'Completed' },
  CANCELLED: { badge: 'bg-red-500/15 text-red-400 border-red-500/30', label: 'Cancelled' },
};
