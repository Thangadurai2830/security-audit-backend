import { Schema, model, Document } from 'mongoose';

export interface IAuditLog extends Document {
  actor: string;
  role: string;
  action: string;
  resource: string;
  resourceType: string;
  ipAddress: string;
  region: string;
  severity: string;
  status: string;
  timestamp: Date;
}

const auditLogSchema = new Schema<IAuditLog>(
  {
    actor: { type: String, required: true, index: true },
    role: { type: String, required: true, index: true },
    action: { type: String, required: true, index: true },
    resource: { type: String, required: true },
    resourceType: { type: String, required: true, index: true },
    ipAddress: { type: String, required: true },
    region: { type: String, required: true, index: true },
    severity: { type: String, required: true, index: true },
    status: { type: String, required: true, index: true },
    timestamp: { type: Date, required: true, index: true },
  },
  { timestamps: false, versionKey: false },
);

// Compound index to serve the common "filter by severity/status, sort by
// timestamp" access pattern in a single index scan.
auditLogSchema.index({ severity: 1, timestamp: -1 });
auditLogSchema.index({ status: 1, timestamp: -1 });

// Text index backs the free-text search box across the fields an
// investigator is most likely to search by.
auditLogSchema.index({ actor: 'text', resource: 'text', action: 'text' });

export const AuditLog = model<IAuditLog>('AuditLog', auditLogSchema);
