import { FilterQuery } from 'mongoose';
import { IAuditLog } from '../models/AuditLog';
import { FILTERABLE_FIELDS, FilterableField, SORTABLE_FIELDS } from '../types/auditLog.types';

const DEFAULT_LIMIT = 25;
const MAX_LIMIT = 100;
const DEFAULT_SORT_FIELD = 'timestamp';

export interface ParsedListQuery {
  filter: FilterQuery<IAuditLog>;
  sort: Record<string, 1 | -1>;
  page: number;
  limit: number;
  skip: number;
}

function isFilterableField(field: string): field is FilterableField {
  return (FILTERABLE_FIELDS as readonly string[]).includes(field);
}

/**
 * Turns raw req.query into a safe Mongo filter + sort + pagination spec.
 * Every field name is checked against an allowlist so a query string like
 * `?timestamp[$gt]=...` or `?sortBy=$where` can never reach Mongo verbatim.
 */
export function parseListQuery(query: Record<string, unknown>): ParsedListQuery {
  const filter: FilterQuery<IAuditLog> = {};

  for (const field of FILTERABLE_FIELDS) {
    const raw = query[field];
    if (typeof raw !== 'string' || raw.trim() === '') continue;
    const values = raw
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean);
    if (values.length === 1) {
      filter[field] = values[0];
    } else if (values.length > 1) {
      filter[field] = { $in: values };
    }
  }

  const search = query.search;
  if (typeof search === 'string' && search.trim() !== '') {
    filter.$text = { $search: search.trim() };
  }

  const from = query.from;
  const to = query.to;
  if (typeof from === 'string' || typeof to === 'string') {
    const range: Record<string, Date> = {};
    if (typeof from === 'string' && !Number.isNaN(Date.parse(from))) {
      range.$gte = new Date(from);
    }
    if (typeof to === 'string' && !Number.isNaN(Date.parse(to))) {
      range.$lte = new Date(to);
    }
    if (Object.keys(range).length > 0) {
      filter.timestamp = range;
    }
  }

  const sortByRaw = typeof query.sortBy === 'string' ? query.sortBy : DEFAULT_SORT_FIELD;
  const sortBy = (SORTABLE_FIELDS as readonly string[]).includes(sortByRaw)
    ? sortByRaw
    : DEFAULT_SORT_FIELD;
  const sortOrder = query.sortOrder === 'asc' ? 1 : -1;
  const sort: Record<string, 1 | -1> = { [sortBy]: sortOrder };

  const pageNum = Number(query.page);
  const page = Number.isInteger(pageNum) && pageNum > 0 ? pageNum : 1;

  const limitNum = Number(query.limit);
  const limit =
    Number.isInteger(limitNum) && limitNum > 0 ? Math.min(limitNum, MAX_LIMIT) : DEFAULT_LIMIT;

  const skip = (page - 1) * limit;

  return { filter, sort, page, limit, skip };
}

export { isFilterableField };
