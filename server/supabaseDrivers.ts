import { sanitizeLogMessage } from './logger';

export interface NormalizedDriver {
  id: string;
  name: string;
  phone?: string;
  email?: string;
  vehicle?: string;
  plate?: string;
  zone?: string;
  active: boolean;
  assignedToStore: boolean;
  assignedStoresCount: number;
  createdAt?: string;
}

interface TableSchemaMeta {
  pkColumn: string;
  storeColumn: string | null;
  storeColumnMode: 'array' | 'json' | 'scalar_number' | 'scalar_text';
  fetchedAt: number;
}

const schemaCache = new Map<string, TableSchemaMeta>();
const SCHEMA_TTL_MS = 5 * 60 * 1000;

const SAFE_IDENT_REGEX = /^[a-zA-Z_][a-zA-Z0-9_]*$/;
const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;

const PRIORITIZED_STORE_COLUMNS = [
  'Asociado',
  'asociado',
  'asociados',
  'tienda_ids',
  'tiendas_ids',
  'tiendas_asignadas',
  'tiendas_asociadas',
  'store_ids',
  'vendor_ids',
  'id_tiendas',
  'tiendas',
  'stores',
  'tienda_id',
  'id_tienda',
  'store_id',
  'vendor_id',
  'id_vendor',
];

const PLURAL_STORE_COLUMN_HINT = /(?:ids|tiendas|stores|vendors|asociados?)$/i;

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (lower === 'localhost' || lower === '::1' || lower === '[::1]') return true;
  if (/^127\./.test(lower)) return true;
  if (/^10\./.test(lower)) return true;
  if (/^192\.168\./.test(lower)) return true;
  if (/^169\.254\./.test(lower)) return true;
  if (/^0\./.test(lower)) return true;
  const m172 = lower.match(/^172\.(\d+)\./);
  if (m172) {
    const second = parseInt(m172[1], 10);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

function cleanEnvVal(val: string | undefined): string {
  return String(val || '')
    .trim()
    .replace(/^['"]+|['"]+$/g, '')
    .trim();
}

export function getSupabaseConfig(): {
  configured: boolean;
  missing: string[];
  baseUrl?: string;
  apiKey?: string;
  table: string;
  explicitStoreColumn?: string;
} {
  const rawUrl = cleanEnvVal(
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL
  );
  const rawKey = cleanEnvVal(
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SERVICE_KEY ||
    process.env.SUPABASE_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY
  );
  const rawTable = cleanEnvVal(process.env.SUPABASE_REPARTIDORES_TABLE) || 'Repartidores';
  const rawStoreCol = cleanEnvVal(process.env.SUPABASE_REPARTIDOR_STORE_COLUMN);

  const missing: string[] = [];
  if (!rawUrl) missing.push('SUPABASE_URL');
  if (!rawKey) missing.push('SUPABASE_SECRET_KEY');

  if (missing.length > 0) {
    return { configured: false, missing, table: rawTable };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(rawUrl);
  } catch {
    throw Object.assign(new Error('La configuración del directorio de repartidores no es válida.'), { httpStatus: 500 });
  }

  if (parsedUrl.protocol !== 'https:' || isPrivateOrLoopbackHost(parsedUrl.hostname)) {
    throw Object.assign(
      new Error('La dirección del servicio de repartidores no es válida.'),
      { httpStatus: 500 }
    );
  }

  if (!SAFE_IDENT_REGEX.test(rawTable)) {
    throw Object.assign(new Error('Configuración de lista de repartidores no válida.'), { httpStatus: 500 });
  }

  if (rawStoreCol && !SAFE_IDENT_REGEX.test(rawStoreCol)) {
    throw Object.assign(new Error('Configuración de columna de tienda no válida.'), { httpStatus: 500 });
  }

  return {
    configured: true,
    missing: [],
    baseUrl: parsedUrl.origin,
    apiKey: rawKey,
    table: rawTable,
    explicitStoreColumn: rawStoreCol || undefined,
  };
}

function buildSupabaseHeaders(apiKey: string, extra: Record<string, string> = {}): Record<string, string> {
  return {
    apikey: apiKey,
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
    Accept: 'application/json',
    ...extra,
  };
}

function detectPkColumn(columns: string[]): string {
  for (const candidate of ['id', 'repartidor_id', 'driver_id', 'uuid', 'uid']) {
    if (columns.includes(candidate)) return candidate;
  }
  return columns[0] || 'id';
}

function detectStoreColumn(columns: string[], explicitCol?: string): string | null {
  if (explicitCol && columns.includes(explicitCol)) return explicitCol;
  for (const candidate of PRIORITIZED_STORE_COLUMNS) {
    if (columns.includes(candidate)) return candidate;
  }
  const fuzzy = columns.find((c) => /tienda|store|vendor|asociad/i.test(c));
  return fuzzy || null;
}

function detectStoreColumnMode(
  storeCol: string | null,
  propSpec: any,
  sampleValue?: any
): TableSchemaMeta['storeColumnMode'] {
  if (Array.isArray(sampleValue)) return 'array';
  const type = String(propSpec?.type || '').toLowerCase();
  const format = String(propSpec?.format || '').toLowerCase();
  if (type === 'array' || format.endsWith('[]')) return 'array';
  if (format === 'jsonb' || format === 'json') return 'json';
  if (type === 'integer' || format === 'integer' || format === 'bigint' || format === 'smallint') {
    return 'scalar_number';
  }
  if (storeCol && PLURAL_STORE_COLUMN_HINT.test(storeCol) && (type === '' || type === 'string')) {
    return format === 'text' || type === 'string' ? 'scalar_text' : 'array';
  }
  return type === 'string' ? 'scalar_text' : 'scalar_number';
}

async function getTableSchema(
  baseUrl: string,
  apiKey: string,
  table: string,
  explicitStoreCol?: string,
  sampleRow?: Record<string, any>
): Promise<TableSchemaMeta> {
  const cacheKey = `${baseUrl}:${table}:${explicitStoreCol || ''}`;
  const cached = schemaCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < SCHEMA_TTL_MS && (!sampleRow || cached.storeColumn)) {
    return cached;
  }

  let properties: Record<string, any> = {};
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    const res = await fetch(`${baseUrl}/rest/v1/`, {
      method: 'GET',
      headers: buildSupabaseHeaders(apiKey, { Accept: 'application/openapi+json' }),
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (res.ok) {
      const spec: any = await res.json().catch(() => null);
      const def = spec?.definitions?.[table] || spec?.components?.schemas?.[table];
      if (def?.properties && typeof def.properties === 'object') {
        properties = def.properties;
      }
    }
  } catch {
    // Fall back gracefully to sample row inspection
  }

  const allCols = Array.from(
    new Set([
      ...Object.keys(properties).filter((k) => SAFE_IDENT_REGEX.test(k)),
      ...Object.keys(sampleRow || {}).filter((k) => SAFE_IDENT_REGEX.test(k)),
    ])
  );

  const pkColumn = detectPkColumn(allCols);
  const storeColumn = detectStoreColumn(allCols, explicitStoreCol);
  const storeColumnMode = detectStoreColumnMode(
    storeColumn,
    storeColumn ? properties[storeColumn] : undefined,
    storeColumn && sampleRow ? sampleRow[storeColumn] : undefined
  );

  const meta: TableSchemaMeta = {
    pkColumn,
    storeColumn,
    storeColumnMode,
    fetchedAt: Date.now(),
  };

  if (allCols.length > 0) {
    schemaCache.set(cacheKey, meta);
  }
  return meta;
}

export function normalizeStoreIdList(rawVal: unknown): number[] {
  if (rawVal === null || rawVal === undefined || rawVal === '') return [];

  if (Array.isArray(rawVal)) {
    const out: number[] = [];
    for (const v of rawVal) {
      const n = parseInt(String(v).trim(), 10);
      if (!isNaN(n) && n > 0 && !out.includes(n)) out.push(n);
    }
    return out;
  }

  if (typeof rawVal === 'number') {
    return rawVal > 0 ? [Math.trunc(rawVal)] : [];
  }

  const str = String(rawVal).trim();
  if (!str) return [];

  if (str.startsWith('[') && str.endsWith(']')) {
    try {
      const parsed = JSON.parse(str);
      if (Array.isArray(parsed)) return normalizeStoreIdList(parsed);
    } catch {
      // fall through
    }
  }

  // Handle Postgres array syntax "{1,2,3}" or comma-separated "1,2,3"
  const cleaned = str.replace(/^\{|\}$/g, '');
  const out: number[] = [];
  for (const part of cleaned.split(',')) {
    const n = parseInt(part.replace(/["']/g, '').trim(), 10);
    if (!isNaN(n) && n > 0 && !out.includes(n)) out.push(n);
  }
  return out;
}

function pickString(row: Record<string, any>, keys: string[]): string | undefined {
  for (const k of keys) {
    const v = row[k];
    if (v !== null && v !== undefined && String(v).trim() !== '') {
      return String(v).trim();
    }
  }
  return undefined;
}

function resolveDriverActive(row: Record<string, any>): boolean {
  for (const boolKey of [
    'is_available',
    'activo',
    'active',
    'disponible',
    'available',
    'habilitado',
    'enabled',
  ]) {
    if (typeof row[boolKey] === 'boolean') return row[boolKey];
    if (row[boolKey] === 1 || row[boolKey] === '1' || row[boolKey] === 'true') return true;
    if (row[boolKey] === 0 || row[boolKey] === '0' || row[boolKey] === 'false') return false;
  }
  const statusStr = pickString(row, ['estado', 'status']);
  if (statusStr) {
    const lower = statusStr.toLowerCase();
    if (['inactivo', 'inactive', 'suspendido', 'suspended', 'bloqueado', 'blocked', 'baja'].includes(lower)) {
      return false;
    }
  }
  return true;
}

export function mapDriverRow(
  row: Record<string, any>,
  pkColumn: string,
  storeColumn: string | null,
  vendorId: number
): NormalizedDriver {
  const idVal = row[pkColumn] ?? row.id ?? row.repartidor_id ?? row.uuid ?? '';
  const id = String(idVal);

  const combinedName = [row.nombre, row.apellido, row.apellidos].filter(Boolean).join(' ').trim() ||
    [row.first_name, row.last_name].filter(Boolean).join(' ').trim();

  const name =
    pickString(row, ['nombre_completo', 'full_name', 'nombre', 'name', 'usuario', 'username']) ||
    combinedName ||
    `Repartidor #${id}`;

  const storeIds = storeColumn ? normalizeStoreIdList(row[storeColumn]) : [];

  return {
    id,
    name,
    phone: pickString(row, ['telefono', 'celular', 'whatsapp', 'phone', 'movil', 'tel']),
    email: pickString(row, ['email', 'correo', 'mail']),
    vehicle: pickString(row, ['vehicle_type', 'vehiculo', 'tipo_vehiculo', 'vehicle', 'transporte', 'medio']),
    plate: pickString(row, ['license_plate', 'placa', 'matricula', 'plate', 'chapa']),
    zone: pickString(row, ['zona', 'municipio', 'ciudad', 'zone', 'area', 'provincia']),
    active: resolveDriverActive(row),
    assignedToStore: storeIds.includes(vendorId),
    assignedStoresCount: storeIds.length,
    createdAt: pickString(row, ['created_at', 'fecha_registro']),
  };
}

export async function listDriversForVendor(vendorId: number): Promise<{
  drivers: NormalizedDriver[];
  storeColumn: string | null;
}> {
  const cfg = getSupabaseConfig();
  if (!cfg.configured || !cfg.baseUrl || !cfg.apiKey) {
    throw Object.assign(new Error('Servicio de repartidores no configurado en el servidor.'), { httpStatus: 503 });
  }

  let targetTable = cfg.table;

  const executeFetch = async (tableName: string) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 10000);
    const fetchUrl = `${cfg.baseUrl}/rest/v1/${encodeURIComponent(tableName)}?select=*&limit=500`;
    try {
      const r = await fetch(fetchUrl, {
        method: 'GET',
        headers: buildSupabaseHeaders(cfg.apiKey!),
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      return r;
    } catch (err) {
      clearTimeout(timer);
      throw err;
    }
  };

  let res = await executeFetch(targetTable);

  // If 404, check alternative casing (e.g. Repartidores vs repartidores)
  if (res.status === 404) {
    const altTable = targetTable === 'repartidores' ? 'Repartidores' : 'repartidores';
    const altRes = await executeFetch(altTable);
    if (altRes.ok || altRes.status !== 404) {
      targetTable = altTable;
      res = altRes;
    }
  }

  if (!res.ok) {
    // Fallback: Check if secure RPC function get_repartidores_para_tiendas is defined
    try {
      const ctrlRpc = new AbortController();
      const timerRpc = setTimeout(() => ctrlRpc.abort(), 8000);
      const rpcRes = await fetch(`${cfg.baseUrl}/rest/v1/rpc/get_repartidores_para_tiendas`, {
        method: 'POST',
        headers: buildSupabaseHeaders(cfg.apiKey!),
        body: JSON.stringify({}),
        signal: ctrlRpc.signal,
      });
      clearTimeout(timerRpc);
      if (rpcRes.ok) {
        const rpcRows = await rpcRes.json();
        if (Array.isArray(rpcRows)) {
          const drivers = rpcRows
            .map((r: any) => mapDriverRow(r, 'id', 'Asociado', vendorId))
            .sort((a, b) => {
              if (a.assignedToStore !== b.assignedToStore) return a.assignedToStore ? -1 : 1;
              return a.name.localeCompare(b.name, 'es');
            });
          return {
            drivers,
            storeColumn: 'Asociado',
          };
        }
      }
    } catch {
      // Fall through to standard error handling
    }

    const errText = await res.text().catch(() => '');
    console.error('[Drivers] listDriversForVendor failed:', res.status, sanitizeLogMessage(errText).slice(0, 160));
    if (res.status === 401 && errText.includes('permission denied')) {
      throw Object.assign(
        new Error('Permiso insuficiente en el servidor para consultar los repartidores.'),
        { httpStatus: 502 }
      );
    }
    throw Object.assign(
      new Error('No se pudo consultar la lista de repartidores en este momento.'),
      { httpStatus: 502 }
    );
  }

  const rows = await res.json();
  if (!Array.isArray(rows)) {
    throw new Error('Formato de respuesta inesperado al consultar repartidores.');
  }

  const refinedSchema =
    rows.length > 0
      ? await getTableSchema(cfg.baseUrl, cfg.apiKey, targetTable, cfg.explicitStoreColumn, rows[0])
      : await getTableSchema(cfg.baseUrl, cfg.apiKey, targetTable, cfg.explicitStoreColumn);

  const drivers = rows
    .map((r: any) => mapDriverRow(r, refinedSchema.pkColumn, refinedSchema.storeColumn, vendorId))
    .sort((a, b) => {
      if (a.assignedToStore !== b.assignedToStore) return a.assignedToStore ? -1 : 1;
      return a.name.localeCompare(b.name, 'es');
    });

  return {
    drivers,
    storeColumn: refinedSchema.storeColumn,
  };
}

export async function assignDriverToVendor(
  driverId: string,
  vendorId: number,
  assign: boolean
): Promise<NormalizedDriver> {
  if (!SAFE_ID_REGEX.test(driverId)) {
    throw Object.assign(new Error('Repartidor seleccionado no válido.'), { httpStatus: 400 });
  }

  const cfg = getSupabaseConfig();
  if (!cfg.configured || !cfg.baseUrl || !cfg.apiKey) {
    throw Object.assign(new Error('Servicio de repartidores no configurado en el servidor.'), { httpStatus: 503 });
  }

  let targetTable = cfg.table;
  let initialSchema = await getTableSchema(cfg.baseUrl, cfg.apiKey, targetTable, cfg.explicitStoreColumn);

  const fetchDriverRow = async (tableToUse: string, schemaToUse: TableSchemaMeta) => {
    const rowUrl = `${cfg.baseUrl}/rest/v1/${encodeURIComponent(tableToUse)}?${encodeURIComponent(schemaToUse.pkColumn)}=eq.${encodeURIComponent(driverId)}&select=*&limit=1`;
    const ctrlRead = new AbortController();
    const timerRead = setTimeout(() => ctrlRead.abort(), 9000);
    try {
      const r = await fetch(rowUrl, {
        method: 'GET',
        headers: buildSupabaseHeaders(cfg.apiKey!),
        signal: ctrlRead.signal,
      });
      clearTimeout(timerRead);
      return r;
    } catch (err) {
      clearTimeout(timerRead);
      throw err;
    }
  };

  let readRes = await fetchDriverRow(targetTable, initialSchema);
  if (readRes.status === 404) {
    const altTable = targetTable === 'repartidores' ? 'Repartidores' : 'repartidores';
    const altSchema = await getTableSchema(cfg.baseUrl, cfg.apiKey, altTable, cfg.explicitStoreColumn);
    const altRes = await fetchDriverRow(altTable, altSchema);
    if (altRes.ok || altRes.status !== 404) {
      targetTable = altTable;
      initialSchema = altSchema;
      readRes = altRes;
    }
  }

  if (!readRes.ok) {
    // Fallback: Check if secure RPC function toggle_tienda_asociada is available
    try {
      const ctrlToggle = new AbortController();
      const timerToggle = setTimeout(() => ctrlToggle.abort(), 9000);
      const rpcToggle = await fetch(`${cfg.baseUrl}/rest/v1/rpc/toggle_tienda_asociada`, {
        method: 'POST',
        headers: buildSupabaseHeaders(cfg.apiKey!),
        body: JSON.stringify({
          p_repartidor_id: driverId,
          p_tienda_id: vendorId,
          p_asignar: assign,
        }),
        signal: ctrlToggle.signal,
      });
      clearTimeout(timerToggle);
      if (rpcToggle.ok) {
        const updatedRow = await rpcToggle.json();
        return mapDriverRow(updatedRow, 'id', 'Asociado', vendorId);
      }
    } catch {
      // Fall through
    }

    const errText = await readRes.text().catch(() => '');
    console.error('[Drivers] read driver failed:', readRes.status, sanitizeLogMessage(errText).slice(0, 160));
    if (readRes.status === 401 && errText.includes('permission denied')) {
      throw Object.assign(
        new Error('Permiso insuficiente en el servidor para gestionar repartidores.'),
        { httpStatus: 502 }
      );
    }
    throw Object.assign(
      new Error('No se pudo consultar la información del repartidor en este momento.'),
      { httpStatus: 502 }
    );
  }

  const existingRows = await readRes.json();
  if (!Array.isArray(existingRows) || existingRows.length === 0) {
    throw Object.assign(new Error('Repartidor no encontrado en el registro.'), { httpStatus: 404 });
  }

  const existingRow = existingRows[0];
  const schema = await getTableSchema(
    cfg.baseUrl,
    cfg.apiKey,
    targetTable,
    cfg.explicitStoreColumn,
    existingRow
  );

  if (!schema.storeColumn || !SAFE_IDENT_REGEX.test(schema.storeColumn)) {
    throw Object.assign(
      new Error('No se encontró una estructura compatible para asignar tiendas al repartidor.'),
      { httpStatus: 422 }
    );
  }

  const storeCol = schema.storeColumn;
  const currentRawVal = existingRow[storeCol];
  const currentIds = normalizeStoreIdList(currentRawVal);

  let nextColumnValue: any;

  if (schema.storeColumnMode === 'array' || schema.storeColumnMode === 'json' || Array.isArray(currentRawVal)) {
    const nextIds = assign
      ? Array.from(new Set([...currentIds, vendorId]))
      : currentIds.filter((id) => id !== vendorId);
    nextColumnValue = nextIds;
  } else if (schema.storeColumnMode === 'scalar_text') {
    const isPlural = PLURAL_STORE_COLUMN_HINT.test(storeCol) || (typeof currentRawVal === 'string' && currentRawVal.includes(','));
    if (isPlural) {
      const nextIds = assign
        ? Array.from(new Set([...currentIds, vendorId]))
        : currentIds.filter((id) => id !== vendorId);
      nextColumnValue = nextIds.join(',');
    } else {
      if (assign) {
        nextColumnValue = String(vendorId);
      } else {
        const currentScalar = currentIds[0];
        nextColumnValue = currentScalar === vendorId ? null : currentRawVal;
      }
    }
  } else {
    // scalar_number
    if (assign) {
      nextColumnValue = vendorId;
    } else {
      const currentScalar = currentIds[0];
      nextColumnValue = currentScalar === vendorId ? null : currentRawVal;
    }
  }

  const patchUrl = `${cfg.baseUrl}/rest/v1/${encodeURIComponent(targetTable)}?${encodeURIComponent(schema.pkColumn)}=eq.${encodeURIComponent(driverId)}`;

  const ctrlWrite = new AbortController();
  const timerWrite = setTimeout(() => ctrlWrite.abort(), 9000);
  const patchRes = await fetch(patchUrl, {
    method: 'PATCH',
    headers: buildSupabaseHeaders(cfg.apiKey, { Prefer: 'return=representation' }),
    body: JSON.stringify({ [storeCol]: nextColumnValue }),
    signal: ctrlWrite.signal,
  });
  clearTimeout(timerWrite);

  if (!patchRes.ok) {
    // Fallback: Check if secure RPC function toggle_tienda_asociada is available
    try {
      const ctrlToggle = new AbortController();
      const timerToggle = setTimeout(() => ctrlToggle.abort(), 9000);
      const rpcToggle = await fetch(`${cfg.baseUrl}/rest/v1/rpc/toggle_tienda_asociada`, {
        method: 'POST',
        headers: buildSupabaseHeaders(cfg.apiKey!),
        body: JSON.stringify({
          p_repartidor_id: driverId,
          p_tienda_id: vendorId,
          p_asignar: assign,
        }),
        signal: ctrlToggle.signal,
      });
      clearTimeout(timerToggle);
      if (rpcToggle.ok) {
        const updatedRow = await rpcToggle.json();
        return mapDriverRow(updatedRow, schema.pkColumn, storeCol, vendorId);
      }
    } catch {
      // Fall through
    }

    const errText = await patchRes.text().catch(() => '');
    console.error('[Drivers] update driver assignment failed:', patchRes.status, sanitizeLogMessage(errText).slice(0, 160));
    throw Object.assign(
      new Error('No se pudo actualizar la asignación del repartidor en este momento.'),
      { httpStatus: 502 }
    );
  }

  const updatedRows = await patchRes.json().catch(() => []);
  const updatedRow = Array.isArray(updatedRows) && updatedRows[0]
    ? updatedRows[0]
    : { ...existingRow, [storeCol]: nextColumnValue };

  return mapDriverRow(updatedRow, schema.pkColumn, storeCol, vendorId);
}
