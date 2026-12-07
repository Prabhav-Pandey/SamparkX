import React, { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { publishLiveEvent } from '@/services/realtimeApi';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import type { IncidentCategory, IncidentSeverity, OperationalEvent, OrganizationMember } from '@/types';

interface CreateIncidentModalProps {
  open: boolean;
  onClose: () => void;
  orgId: string;
  events: OperationalEvent[];
  responders: OrganizationMember[];
  onCreated: () => void;
}

export function CreateIncidentModal({
  open,
  onClose,
  orgId,
  events,
  responders,
  onCreated,
}: CreateIncidentModalProps) {
  const { user, session } = useAuth();
  const { toast } = useToast();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<IncidentCategory>('MEDICAL');
  const [severity, setSeverity] = useState<IncidentSeverity>('HIGH');
  const [location, setLocation] = useState('');
  const [eventId, setEventId] = useState(events[0]?.id ?? '');
  const [responderId, setResponderId] = useState('');
  const [saving, setSaving] = useState(false);

  const selectedEventId = eventId || events[0]?.id || '';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !selectedEventId) {
      toast({ title: 'Select an event first', variant: 'error' });
      return;
    }

    setSaving(true);
    try {
      const incidentCode = `RX-${Math.floor(1000 + Math.random() * 9000)}`;
      const initialStatus = responderId ? 'ASSIGNED' : 'REPORTED';

      const { data: incident, error } = await supabase
        .from('incidents')
        .insert({
          incident_code: incidentCode,
          organization_id: orgId,
          event_id: selectedEventId,
          title: title.trim(),
          description: description.trim(),
          category,
          severity,
          location: location.trim(),
          status: initialStatus,
          assigned_responder_id: responderId || null,
          created_by: user.id,
        })
        .select('*')
        .single();

      if (error) throw error;

      // Append creation activity log
      await supabase.from('incident_activity_logs').insert({
        incident_id: incident.id,
        organization_id: orgId,
        actor_id: user.id,
        action_type: 'INCIDENT_CREATED',
        new_status: initialStatus,
        message: `Incident ${incidentCode} reported: ${title.trim()}`,
      });

      let assignedResponderName: string | undefined;
      if (responderId) {
        const respMember = responders.find((r) => r.user_id === responderId);
        assignedResponderName = respMember?.profiles?.full_name ?? respMember?.profiles?.email;

        await supabase.from('incident_assignments').insert({
          incident_id: incident.id,
          organization_id: orgId,
          responder_id: responderId,
          assigned_by: user.id,
          status: 'PENDING',
        });

        await supabase.from('incident_activity_logs').insert({
          incident_id: incident.id,
          organization_id: orgId,
          actor_id: user.id,
          action_type: 'INCIDENT_ASSIGNED',
          previous_status: 'REPORTED',
          new_status: 'ASSIGNED',
          message: `Assigned to ${assignedResponderName ?? 'responder'}`,
        });

        await supabase.from('notifications').insert({
          organization_id: orgId,
          user_id: responderId,
          incident_id: incident.id,
          title: `New ${severity} Incident: ${incidentCode}`,
          body: `${title.trim()} at ${location.trim()}`,
          type: 'ASSIGNMENT',
        });
      }

      if (session?.access_token) {
        await publishLiveEvent(session.access_token, {
          type: responderId ? 'INCIDENT_ASSIGNED' : 'INCIDENT_CREATED',
          organizationId: orgId,
          eventId: selectedEventId,
          incidentId: incident.id,
          incidentCode,
          title: title.trim(),
          severity,
          status: initialStatus,
          responderId: responderId || undefined,
          responderName: assignedResponderName,
          message: responderId
            ? `${incidentCode} created & assigned to ${assignedResponderName}`
            : `${incidentCode} created (${severity})`,
        });
      }

      toast({ title: `Incident ${incidentCode} created`, variant: 'success' });
      setTitle('');
      setDescription('');
      setLocation('');
      setResponderId('');
      onCreated();
      onClose();
    } catch (err: unknown) {
      toast({
        title: 'Failed to create incident',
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
      title="Report & Dispatch Incident"
      subtitle="Persists to Supabase and broadcasts live via Java TCP & SSE"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1">Operational Event</label>
          <select
            required
            value={selectedEventId}
            onChange={(e) => setEventId(e.target.value)}
            className="w-full rounded-lg border border-slate-700/80 bg-[#0B1020] px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
          >
            {events.length === 0 && <option value="">No events available — create an event first</option>}
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.name} ({ev.status})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1">Incident Title</label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Medical assistance required near Gate 3"
            className="w-full rounded-lg border border-slate-700/80 bg-[#0B1020] px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as IncidentCategory)}
              className="w-full rounded-lg border border-slate-700/80 bg-[#0B1020] px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
            >
              <option value="MEDICAL">MEDICAL</option>
              <option value="FIRE">FIRE</option>
              <option value="SECURITY">SECURITY</option>
              <option value="ELECTRICAL">ELECTRICAL</option>
              <option value="LOGISTICS">LOGISTICS</option>
              <option value="CROWD_CONTROL">CROWD_CONTROL</option>
              <option value="OTHER">OTHER</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Severity</label>
            <select
              value={severity}
              onChange={(e) => setSeverity(e.target.value as IncidentSeverity)}
              className="w-full rounded-lg border border-slate-700/80 bg-[#0B1020] px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
            >
              <option value="LOW">LOW</option>
              <option value="MEDIUM">MEDIUM</option>
              <option value="HIGH">HIGH</option>
              <option value="CRITICAL">CRITICAL</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Location / Zone</label>
            <input
              type="text"
              required
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="North Concourse · Gate 3"
              className="w-full rounded-lg border border-slate-700/80 bg-[#0B1020] px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Assign Responder (Optional)</label>
            <select
              value={responderId}
              onChange={(e) => setResponderId(e.target.value)}
              className="w-full rounded-lg border border-slate-700/80 bg-[#0B1020] px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
            >
              <option value="">Unassigned (Queue)</option>
              {responders.map((r) => (
                <option key={r.user_id} value={r.user_id}>
                  {r.profiles?.full_name ?? r.profiles?.email} ({r.profiles?.availability_status ?? 'ONLINE'})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1">Description</label>
          <textarea
            rows={3}
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe situation details, immediate risks, and dispatch instructions..."
            className="w-full rounded-lg border border-slate-700/80 bg-[#0B1020] px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={saving} disabled={events.length === 0}>
            Create &amp; Dispatch
          </Button>
        </div>
      </form>
    </Modal>
  );
}
