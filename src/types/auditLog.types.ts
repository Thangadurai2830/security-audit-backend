export const SEVERITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const;
export type Severity = (typeof SEVERITIES)[number];

export interface AuditLogInput {
  actor: string;
  role: string;
  action: string;
  resource: string;
  resourceType: string;
  ipAddress: string;
  region: string;
  severity: string;
  status: string;
  timestamp: string;
}

export const FILTERABLE_FIELDS = [
  'actor',
  'role',
  'action',
  'resourceType',
  'region',
  'severity',
  'status',
] as const;
export type FilterableField = (typeof FILTERABLE_FIELDS)[number];

export const SORTABLE_FIELDS = [
  'actor',
  'role',
  'action',
  'resourceType',
  'region',
  'severity',
  'status',
  'timestamp',
] as const;
export type SortableField = (typeof SORTABLE_FIELDS)[number];

export interface PaginatedResult<T> {
  data: T[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}
