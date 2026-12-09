import type { AuthRole } from './contracts';

export type AppRoutePath = '/citizen' | '/responder' | '/command' | '/shelters' | '/sheltergrid';

export interface AppRouteDefinition {
  path: AppRoutePath;
  label: string;
  description: string;
  allowedRoles: AuthRole[];
  ownerMember: 'Member 1' | 'Member 2' | 'Member 3';
}

export const APP_ROUTES: AppRouteDefinition[] = [
  {
    path: '/citizen',
    label: 'Citizen Portal',
    description: 'QuickSOS, Rescue Tracker, LifeGuard AI & Blackout Protocol',
    allowedRoles: ['citizen', 'responder', 'commander', 'shelter_coordinator'],
    ownerMember: 'Member 1'
  },
  {
    path: '/responder',
    label: 'Responder Command',
    description: 'Priority queue, auto-triage, resource dispatch & broadcasts',
    allowedRoles: ['responder', 'commander'],
    ownerMember: 'Member 2'
  },
  {
    path: '/sheltergrid',
    label: 'ShelterGrid & SafeRoute',
    description: 'Interactive map, shelter inventory, A* routing & Doomsday Simulator',
    allowedRoles: ['citizen', 'responder', 'commander', 'shelter_coordinator'],
    ownerMember: 'Member 3'
  }
];

export function canRoleAccessRoute(role: AuthRole, path: AppRoutePath): boolean {
  const normalized =
    path === '/command' ? '/responder' : path === '/shelters' ? '/sheltergrid' : path;
  const route = APP_ROUTES.find((r) => r.path === normalized);
  if (!route) return false;
  return route.allowedRoles.includes(role);
}
