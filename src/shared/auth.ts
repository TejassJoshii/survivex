import type { AppUser, AuthRole } from './contracts';

export interface RolePermissions {
  canSubmitSOS: boolean;
  canAcknowledgeIncident: boolean;
  canDispatchResources: boolean;
  canConfirmPriority: boolean;
  canPublishBroadcasts: boolean;
  canUpdateShelters: boolean;
}

export const ROLE_PERMISSIONS: Record<AuthRole, RolePermissions> = {
  citizen: {
    canSubmitSOS: true,
    canAcknowledgeIncident: false,
    canDispatchResources: false,
    canConfirmPriority: false,
    canPublishBroadcasts: false,
    canUpdateShelters: false
  },
  responder: {
    canSubmitSOS: true,
    canAcknowledgeIncident: true,
    canDispatchResources: true,
    canConfirmPriority: true,
    canPublishBroadcasts: false,
    canUpdateShelters: false
  },
  commander: {
    canSubmitSOS: true,
    canAcknowledgeIncident: true,
    canDispatchResources: true,
    canConfirmPriority: true,
    canPublishBroadcasts: true,
    canUpdateShelters: true
  },
  shelter_coordinator: {
    canSubmitSOS: true,
    canAcknowledgeIncident: false,
    canDispatchResources: false,
    canConfirmPriority: false,
    canPublishBroadcasts: false,
    canUpdateShelters: true
  }
};

export const DEMO_ROLE_USERS: Record<AuthRole, AppUser> = {
  citizen: {
    uid: 'citizen-anon',
    displayName: 'Citizen Device',
    role: 'citizen'
  },
  responder: {
    uid: 'resp-ndrf-01',
    displayName: 'Officer Kulkarni (NDRF)',
    role: 'responder',
    assignedUnitId: 'UNIT-USAR-01'
  },
  commander: {
    uid: 'cmd-aegis-hq',
    displayName: 'Command Lead Deshmukh',
    role: 'commander'
  },
  shelter_coordinator: {
    uid: 'shl-coord-01',
    displayName: 'Shelter Desk Rao',
    role: 'shelter_coordinator',
    shelterId: 'SHL-PUNE-01'
  }
};

export function hasPermission(role: AuthRole, perm: keyof RolePermissions): boolean {
  return ROLE_PERMISSIONS[role][perm];
}
