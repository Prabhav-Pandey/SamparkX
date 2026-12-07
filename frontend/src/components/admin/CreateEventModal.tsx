import React, { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { publishLiveEvent } from '@/services/realtimeApi';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import type { EventStatus, OperationalEvent } from '@/types';

interface CreateEventModalProps {
  open: boolean;
  onClose: () => void;
  orgId: string;
  editingEvent?: OperationalEvent | null;
  onSaved: () => void;
}

export function CreateEventModal({ open, onClose, orgId, editingEvent, onSaved }: CreateEventModalProps) {
  const { user, session } = useAuth();
  const { toast } = useToast();
  const [name, setName] = useState('');
  const [venue, setVenue] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<EventStatus>('ACTIVE');
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (editingEvent) {
      setName(editingEvent.name);
      setVenue(editingEvent.venue);
      setDescription(editingEvent.description ?? '');
      setStatus(editingEvent.status);
      setStartsAt(editingEvent.starts_at.slice(0, 16));
      setEndsAt(editingEvent.ends_at.slice(0, 16));
    } else {
      const now = new Date();
      const later = new Date(now.getTime() + 8 * 60 * 60 * 1000);
      setName('');
      setVenue('');
      setDescription('');
      setStatus('ACTIVE');
      setStartsAt(now.toISOString().slice(0, 16));
      setEndsAt(later.toISOString().slice(0, 16));
    }
  }, [editingEvent, open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    try {
      const payload = {
        organization_id: orgId,
        name: name.trim(),
        venue: venue.trim(),
        description: description.trim() || null,
        status,
        starts_at: new Date(startsAt).toISOString(),
        ends_at: new Date(endsAt).toISOString(),
      };

      if (editingEvent) {
        const { error } = await supabase.from('events').update(payload).eq('id', editingEvent.id);
        if (error) throw error;
        toast({ title: 'Event updated', variant: 'success' });
      } else {
        const { error } = await supabase.from('events').insert({ ...payload, created_by: user.id });
        if (error) throw error;
        toast({ title: 'Event created', description: name, variant: 'success' });
      }

      if (session?.access_token) {
        await publishLiveEvent(session.access_token, {
          type: 'EVENT_UPDATED',
          organizationId: orgId,
          title: name.trim(),
          status,
          message: `Event "${name.trim()}" ${editingEvent ? 'updated' : 'created'} (${status})`,
        });
      }

      onSaved();
      onClose();
    } catch (err: unknown) {
      toast({
        title: 'Could not save event',
        description: err instanceof Error ? err.message : 'Unknown error',
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingEvent ? 'Edit Operational Event' : 'Create Operational Event'}
      subtitle="Define venue, schedule, and operational status"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1">Event Name</label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="City Operations & Safety Summit 2026"
            className="w-full rounded-lg border border-slate-700/80 bg-[#0B1020] px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Venue</label>
            <input
              type="text"
              required
              value={venue}
              onChange={(e) => setVenue(e.target.value)}
              placeholder="Central Convention Arena"
              className="w-full rounded-lg border border-slate-700/80 bg-[#0B1020] px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as EventStatus)}
              className="w-full rounded-lg border border-slate-700/80 bg-[#0B1020] px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
            >
              <option value="PLANNED">PLANNED</option>
              <option value="ACTIVE">ACTIVE</option>
              <option value="COMPLETED">COMPLETED</option>
              <option value="CANCELLED">CANCELLED</option>
            </select>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Starts At</label>
            <input
              type="datetime-local"
              required
              value={startsAt}
              onChange={(e) => setStartsAt(e.target.value)}
              className="w-full rounded-lg border border-slate-700/80 bg-[#0B1020] px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Ends At</label>
            <input
              type="datetime-local"
              required
              value={endsAt}
              onChange={(e) => setEndsAt(e.target.value)}
              className="w-full rounded-lg border border-slate-700/80 bg-[#0B1020] px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1">Description</label>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Operational briefing, zones, and command notes..."
            className="w-full rounded-lg border border-slate-700/80 bg-[#0B1020] px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
          />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            {editingEvent ? 'Save Changes' : 'Create Event'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
