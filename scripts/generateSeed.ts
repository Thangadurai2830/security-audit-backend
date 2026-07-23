import { faker } from '@faker-js/faker';
import { writeFileSync, mkdirSync } from 'fs';
import { join } from 'path';
import { AuditLogInput } from '../src/types/auditLog.types';

const RECORD_COUNT = process.env.SEED_COUNT ? Number(process.env.SEED_COUNT) : 10_000;
const OUTPUT_FILENAME = process.env.SEED_FILENAME ?? `audit-logs-${RECORD_COUNT}.json`;

const ROLES = ['admin', 'engineer', 'analyst', 'auditor', 'viewer'];
const ACTIONS = [
  'DELETE_USER',
  'CREATE_USER',
  'UPDATE_ROLE',
  'LOGIN_FAILED',
  'LOGIN_SUCCESS',
  'EXPORT_DATA',
  'UPDATE_PERMISSIONS',
  'DELETE_RESOURCE',
  'CREATE_RESOURCE',
  'ACCESS_DENIED',
  'PASSWORD_RESET',
  'DISABLE_MFA',
];
const RESOURCE_TYPES = ['USER', 'DOCUMENT', 'BILLING', 'API_KEY', 'ROLE', 'DATABASE', 'SERVER'];
const REGIONS = [
  'ap-south-1',
  'us-east-1',
  'us-west-2',
  'eu-west-1',
  'eu-central-1',
  'ap-southeast-1',
  'sa-east-1',
];
const SEVERITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
const STATUSES = ['Resolved', 'Unresolved', 'In Review'];

function randomResourcePath(resourceType: string): string {
  const id = faker.number.int({ min: 100, max: 9999 });
  return `/api/${resourceType.toLowerCase()}s/${id}`;
}

function generateRecord(): AuditLogInput {
  const resourceType = faker.helpers.arrayElement(RESOURCE_TYPES);
  const timestamp = faker.date.between({ from: '2024-01-01T00:00:00Z', to: '2026-07-23T00:00:00Z' });

  return {
    actor: faker.internet.email({ provider: 'company.com' }).toLowerCase(),
    role: faker.helpers.arrayElement(ROLES),
    action: faker.helpers.arrayElement(ACTIONS),
    resource: randomResourcePath(resourceType),
    resourceType,
    ipAddress: faker.internet.ipv4(),
    region: faker.helpers.arrayElement(REGIONS),
    severity: faker.helpers.arrayElement(SEVERITIES),
    status: faker.helpers.arrayElement(STATUSES),
    timestamp: timestamp.toISOString(),
  };
}

function main() {
  const records: AuditLogInput[] = Array.from({ length: RECORD_COUNT }, generateRecord);
  const outDir = join(__dirname, '..', 'seed');
  mkdirSync(outDir, { recursive: true });
  const outPath = join(outDir, OUTPUT_FILENAME);
  writeFileSync(outPath, JSON.stringify(records, null, 2));
  // eslint-disable-next-line no-console
  console.log(`Wrote ${records.length} records to ${outPath}`);
}

main();
