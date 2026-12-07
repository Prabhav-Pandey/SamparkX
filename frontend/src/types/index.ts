export type AvailabilityStatus = 'ONLINE' | 'BUSY' | 'OFFLINE';
export type OrgRole = 'ADMIN' | 'RESPONDER';
export type EventStatus = 'PLANNED' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED';
export type IncidentCategory =
  | 'MEDICAL'
  | 'FIRE'
  | 'SECURITY'
  | 'ELECTRICAL'
  | 'LOGISTICS'
  | 'CROWD_CONTROL'
  | 'OTHER';
export type IncidentSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type IncidentStatus =
  | 'REPORTED'
  | 'ASSIGNED'
  | 'ACCEPTED'
  | 'EN_ROUTE'
  | 'ON_SITE'
  | 'IN_PROGRESS'
  | 'RESOLVED'
  | 'CLOSED';

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  avatar_url?: string | null;
  availability_status: AvailabilityStatus;
  created_at: string;
  updated_at: string;
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  logo_url?: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface OrganizationMember {
  id: string;
  organization_id: string;
  user_id: string;
  role: OrgRole;
  status: 'ACTIVE' | 'INACTIVE';
  joined_at: string;
  profiles?: Profile;
  organizations?: Organization;
}

export interface OrganizationInvitation {
  id: string;
  organization_id: string;
  email: string;
  role: OrgRole;
  invite_code: string;
  status: 'PENDING' | 'ACCEPTED' | 'REVOKED' | 'EXPIRED';
  invited_by: string;
  accepted_by?: string | null;
  created_at: string;
  expires_at: string;
  organizations?: Organization;
}

export interface OperationalEvent {
  id: string;
  organization_id: string;
  name: string;
  description?: string | null;
  venue: string;
  status: EventStatus;
  starts_at: string;
  ends_at: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface Incident {
  id: string;
  incident_code: string;
  organization_id: string;
  event_id: string;
  title: string;
  description: string;
  category: IncidentCategory;
  severity: IncidentSeverity;
  location: string;
  status: IncidentStatus;
  assigned_responder_id?: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  events?: Pick<OperationalEvent, 'id' | 'name' | 'venue'>;
  responder?: Pick<Profile, 'id' | 'full_name' | 'email' | 'availability_status'> | null;
}

export interface IncidentAssignment {
  id: string;
  incident_id: string;
  organization_id: string;
  responder_id: string;
  assigned_by: string;
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'COMPLETED' | 'REASSIGNED';
  notes?: string | null;
  assigned_at: string;
  responded_at?: string | null;
}

export interface IncidentActivityLog {
  id: string;
  incident_id: string;
  organization_id: string;
  actor_id?: string | null;
  action_type: string;
  previous_status?: string | null;
  new_status?: string | null;
  message: string;
  metadata: Record<string, unknown>;
  created_at: string;
  actor?: Pick<Profile, 'id' | 'full_name' | 'email'> | null;
  incident?: Pick<Incident, 'id' | 'incident_code' | 'title'> | null;
}

export interface NotificationItem {
  id: string;
  organization_id: string;
  user_id: string;
  incident_id?: string | null;
  title: string;
  body: string;
  type: string;
  is_read: boolean;
  created_at: string;
}

export interface TcpEventMessage {
  type: string;
  clientId?: string;
  role?: string;
  organizationId: string;
  eventId?: string;
  incidentId?: string;
  incidentCode?: string;
  title?: string;
  severity?: string;
  status?: string;
  responderId?: string;
  responderName?: string;
  actorId?: string;
  actorName?: string;
  message?: string;
  timestamp: string;
  metadata?: Record<string, unknown>;
}

export interface TcpClientInfo {
  clientId: string;
  organizationId: string;
  role: string;
  remoteAddress: string;
  connectedAt: string;
}
