import { Request, Response, NextFunction } from 'express';
import { AuditLog } from '../models/AuditLog';
import { parseListQuery } from '../utils/queryBuilder';
import { AuditLogInput, FILTERABLE_FIELDS, PaginatedResult } from '../types/auditLog.types';
import { IAuditLog } from '../models/AuditLog';

const REQUIRED_FIELDS: (keyof AuditLogInput)[] = [
  'actor',
  'role',
  'action',
  'resource',
  'resourceType',
  'ipAddress',
  'region',
  'severity',
  'status',
  'timestamp',
];

function validateRecord(record: unknown, index: number): { doc?: AuditLogInput; error?: string } {
  if (typeof record !== 'object' || record === null) {
    return { error: `Row ${index}: not an object` };
  }
  const r = record as Record<string, unknown>;
  for (const field of REQUIRED_FIELDS) {
    if (typeof r[field] !== 'string' || (r[field] as string).trim() === '') {
      return { error: `Row ${index}: missing or invalid field "${field}"` };
    }
  }
  if (Number.isNaN(Date.parse(r.timestamp as string))) {
    return { error: `Row ${index}: invalid timestamp` };
  }
  return { doc: r as unknown as AuditLogInput };
}

export async function bulkUpload(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'No file uploaded. Expected field "file".' });
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(req.file.buffer.toString('utf-8'));
    } catch {
      return res.status(400).json({ message: 'Uploaded file is not valid JSON.' });
    }

    if (!Array.isArray(parsed)) {
      return res.status(400).json({ message: 'Uploaded JSON must be an array of records.' });
    }

    const validDocs: AuditLogInput[] = [];
    const errors: string[] = [];

    parsed.forEach((record, index) => {
      const { doc, error } = validateRecord(record, index);
      if (error) {
        errors.push(error);
      } else if (doc) {
        validDocs.push(doc);
      }
    });

    let insertedCount = 0;
    if (validDocs.length > 0) {
      const result = await AuditLog.insertMany(validDocs, { ordered: false });
      insertedCount = result.length;
    }

    return res.status(201).json({
      insertedCount,
      failedCount: errors.length,
      totalReceived: parsed.length,
      errors: errors.slice(0, 50),
    });
  } catch (err) {
    return next(err);
  }
}

export async function listLogs(req: Request, res: Response, next: NextFunction) {
  try {
    const { filter, sort, page, limit, skip } = parseListQuery(
      req.query as Record<string, unknown>,
    );

    const [result] = await AuditLog.aggregate([
      { $match: filter },
      {
        $facet: {
          data: [{ $sort: sort }, { $skip: skip }, { $limit: limit }],
          totalCount: [{ $count: 'count' }],
        },
      },
    ]);

    const total = result?.totalCount?.[0]?.count ?? 0;
    const data = result?.data ?? [];

    const response: PaginatedResult<IAuditLog> = {
      data,
      page,
      limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    };

    return res.json(response);
  } catch (err) {
    return next(err);
  }
}

export async function getLogById(req: Request, res: Response, next: NextFunction) {
  try {
    const log = await AuditLog.findById(req.params.id);
    if (!log) {
      return res.status(404).json({ message: 'Log not found' });
    }
    return res.json(log);
  } catch (err) {
    return next(err);
  }
}

export async function getDistinctValues(_req: Request, res: Response, next: NextFunction) {
  try {
    const entries = await Promise.all(
      FILTERABLE_FIELDS.map(async (field) => [field, await AuditLog.distinct(field)] as const),
    );
    return res.json(Object.fromEntries(entries));
  } catch (err) {
    return next(err);
  }
}
