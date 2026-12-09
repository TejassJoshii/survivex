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
    canPublishBroadcasts: true,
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
    uid: 'station-laptop-1',
    displayName: 'Laptop 1 • Citizen Portal',
    role: 'citizen'
  },
  responder: {
    uid: 'station-laptop-2',
    displayName: 'Laptop 2 • Responder Command',
    role: 'responder',
    assignedUnitId: 'UNIT-USAR-01'
  },
  commander: {
    uid: 'station-laptop-2-cmd',
    displayName: 'Laptop 2 • Responder Command',
    role: 'commander'
  },
  shelter_coordinator: {
    uid: 'station-laptop-3',
    displayName: 'Laptop 3 • ShelterGrid Admin',
    role: 'shelter_coordinator',
    shelterId: 'SHL-PUNE-01'
  }
};

export function hasPermission(role: AuthRole, perm: keyof RolePermissions): boolean {
  return ROLE_PERMISSIONS[role][perm];
}
