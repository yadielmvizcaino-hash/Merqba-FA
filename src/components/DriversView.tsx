import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  Search,
  Settings,
  Truck,
  UserCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { DeliveryDriver, DokanVendor } from '../types';

type DriverFilterMode = 'all' | 'assigned' | 'unassigned';

interface DriversViewProps {
  vendor: DokanVendor;
  drivers: DeliveryDriver[];
  configured: boolean;
  missingEnv: string[];
  loading: boolean;
  isRefreshing: boolean;
  error: string | null;
  savingDriverId: string | null;
  onRefresh: () => void;
  onToggleAssign: (driver: DeliveryDriver, nextAssigned: boolean) => void;
}

export const DriversView: React.FC<DriversViewProps> = ({
  vendor,
  drivers,
  configured,
  missingEnv,
  loading,
  isRefreshing,
  error,
  savingDriverId,
  onRefresh,
  onToggleAssign,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<DriverFilterMode>('all');

  const assignedCount = useMemo(
    () => drivers.filter((d) => d.assignedToStore).length,
    [drivers]
  );

  const activeDriversCount = useMemo(
    () => drivers.filter((d) => d.active).length,
    [drivers]
  );

  const filteredDrivers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return drivers.filter((driver) => {
      if (filterMode === 'assigned' && !driver.assignedToStore) return false;
      if (filterMode === 'unassigned' && driver.assignedToStore) return false;

      if (!q) return true;
      return (
        driver.name.toLowerCase().includes(q) ||
        driver.id.toLowerCase().includes(q) ||
        (driver.phone || '').toLowerCase().includes(q) ||
        (driver.email || '').toLowerCase().includes(q) ||
        (driver.zone || '').toLowerCase().includes(q) ||
        (driver.plate || '').toLowerCase().includes(q) ||
        (driver.vehicle || '').toLowerCase().includes(q)
      );
    });
  }, [drivers, filterMode, searchQuery]);

  const hasActiveFilters = searchQuery.trim().length > 0 || filterMode !== 'all';

  return (
    <main className="max-w-[2400px] mx-auto px-3 sm:px-6 lg:px-8 py-5 w-full flex-1 space-y-5">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-[#0F172A] tracking-tight">
            Repartidores de {vendor.storeName}
          </h2>
          <p className="text-xs sm:text-sm text-[#64748B] mt-0.5 tabular-nums">
            ID de tienda: #{vendor.id} · Marca los repartidores registrados que deseas agregar a tu tienda en Supabase
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading || isRefreshing}
          className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-[#F8FAFC] active:bg-[#F1F5F9] text-[#0F172A] border border-[#CBD5E1] hover:border-[#94A3B8] text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto disabled:opacity-50"
          title="Recargar tabla de repartidores"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-[#EA580C] ${isRefreshing ? 'animate-spin' : ''}`} />
          <span>Actualizar lista</span>
        </button>
      </div>

      {/* Unconfigured Supabase Setup Notice */}
      {!loading && !configured && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 sm:p-8 max-w-2xl mx-auto space-y-3">
          <div className="w-11 h-11 bg-[#FFF7ED] text-[#EA580C] border border-[#FED7AA] rounded-xl flex items-center justify-center">
            <Settings className="w-5 h-5" />
          </div>
          <h3 className="text-base font-bold text-[#0F172A]">
            Conecta tu base de datos de repartidores en Supabase
          </h3>
          <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
            Para cargar los repartidores registrados y guardar la asignación del ID de tu tienda (#{vendor.id}), configura las variables de servidor en <strong>Secrets</strong>:
          </p>
          <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-3 text-xs font-mono text-[#0F172A] space-y-1">
            {(missingEnv.length > 0 ? missingEnv : ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY']).map((envName) => (
              <div key={envName}>{envName}</div>
            ))}
            <div className="text-[#64748B]">SUPABASE_REPARTIDORES_TABLE=repartidores (opcional)</div>
            <div className="text-[#64748B]">SUPABASE_REPARTIDOR_STORE_COLUMN=tienda_ids (opcional)</div>
          </div>
          <p className="text-xs text-[#64748B]">
            Una vez agregadas, pulsa <strong>Actualizar lista</strong> para cargar automáticamente la tabla de repartidores.
          </p>
        </div>
      )}

      {configured && (
        <>
          {/* 3 KPI Summary Cards */}
          {loading && drivers.length === 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              {[0, 1, 2].map((idx) => (
                <div key={idx} className="bg-white border border-[#E2E8F0] rounded-xl p-4 space-y-2.5 animate-pulse">
                  <div className="h-3 w-28 bg-[#E2E8F0] rounded" />
                  <div className="h-7 w-20 bg-[#F1F5F9] rounded" />
                  <div className="h-3 w-36 bg-[#F1F5F9] rounded" />
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                    Repartidores Registrados
                  </span>
                  <Users className="w-4 h-4 text-[#0F172A] shrink-0" />
                </div>
                <div className="mt-2 text-2xl font-extrabold text-[#0F172A] tabular-nums">
                  {drivers.length}
                </div>
                <p className="mt-1 text-xs text-[#64748B]">
                  Disponibles en el directorio de Supabase
                </p>
              </div>

              <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                    Agregados a Tu Tienda
                  </span>
                  <UserCheck className="w-4 h-4 text-[#16A34A] shrink-0" />
                </div>
                <div className="mt-2 text-2xl font-extrabold text-[#15803D] tabular-nums">
                  {assignedCount}
                </div>
                <p className="mt-1 text-xs text-[#64748B] tabular-nums">
                  Vinculados al ID de tienda #{vendor.id}
                </p>
              </div>

              <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                    Activos en Servicio
                  </span>
                  <Truck className="w-4 h-4 text-[#FF5A00] shrink-0" />
                </div>
                <div className="mt-2 text-2xl font-extrabold text-[#0F172A] tabular-nums">
                  {activeDriversCount}
                </div>
                <p className="mt-1 text-xs text-[#64748B] tabular-nums">
                  {Math.max(0, drivers.length - assignedCount)} disponibles para agregar
                </p>
              </div>
            </div>
          )}

          {/* Filter & Search Toolbar */}
          <section
            aria-label="Filtros de repartidores"
            className="bg-white border border-[#E2E8F0] rounded-xl p-3 sm:p-4 flex flex-col md:flex-row md:items-center gap-2.5"
          >
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar repartidor por nombre, teléfono, zona o placa..."
                aria-label="Buscar repartidores"
                className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:bg-white focus:border-[#FF5A00] transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                  aria-label="Limpiar búsqueda"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div
              role="group"
              aria-label="Filtrar repartidores por asignación"
              className="flex items-center gap-1 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-1 overflow-x-auto scrollbar-none shrink-0"
            >
              {(
                [
                  { id: 'all', label: `Todos (${drivers.length})` },
                  { id: 'assigned', label: `En mi tienda (${assignedCount})` },
                  { id: 'unassigned', label: `Sin agregar (${Math.max(0, drivers.length - assignedCount)})` },
                ] as { id: DriverFilterMode; label: string }[]
              ).map((tab) => {
                const active = filterMode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilterMode(tab.id)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                      active
                        ? 'bg-white text-[#0F172A] border border-[#CBD5E1]'
                        : 'text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Error Banner */}
          {error && (
            <div
              role="alert"
              className="bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-4 space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-[#B91C1C] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs sm:text-sm font-bold text-[#991B1B]">
                      No se pudo cargar o actualizar la tabla de repartidores
                    </p>
                    <p className="text-xs text-[#B91C1C] mt-0.5 leading-relaxed">{error}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onRefresh}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA] text-xs font-bold rounded-lg cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-center"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Reintentar</span>
                </button>
              </div>

              {/permission denied|permiso denegado|grant/i.test(error) && (
                <div className="bg-white border border-[#FCA5A5] rounded-lg p-3 text-xs space-y-2 text-[#475569]">
                  <p className="font-semibold text-[#991B1B]">
                    Solución rápida en Supabase:
                  </p>
                  <p>
                    <strong>Opción A (Recomendada):</strong> Configura en el servidor la clave secreta <code>service_role</code> (se encuentra en tu panel de Supabase &rarr; <em>Project Settings</em> &rarr; <em>API</em> &rarr; <em>Project API keys</em> &rarr; <em>service_role secret</em>).
                  </p>
                  <p>
                    <strong>Opción B (Con tu clave pública actual):</strong> En tu panel de Supabase entra al <strong>SQL Editor</strong> y ejecuta:
                  </p>
                  <pre className="bg-[#0F172A] text-[#38BDF8] p-2.5 rounded text-[11px] font-mono overflow-x-auto select-all leading-relaxed whitespace-pre-wrap">
{`GRANT SELECT, UPDATE ON public."Repartidores" TO anon;
ALTER TABLE public."Repartidores" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Permitir gestión de repartidores" ON public."Repartidores" FOR ALL TO anon USING (true) WITH CHECK (true);`}
                  </pre>
                </div>
              )}
            </div>
          )}

          {/* Drivers Table & Mobile Cards */}
          {loading && drivers.length === 0 ? (
            <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden divide-y divide-[#F1F5F9]">
              {[0, 1, 2, 3, 4].map((row) => (
                <div key={row} className="px-4 py-3.5 flex items-center justify-between gap-4 animate-pulse">
                  <div className="flex items-center gap-3">
                    <div className="w-5 h-5 bg-[#E2E8F0] rounded" />
                    <div className="space-y-1.5">
                      <div className="h-3.5 w-40 bg-[#E2E8F0] rounded" />
                      <div className="h-3 w-24 bg-[#F1F5F9] rounded" />
                    </div>
                  </div>
                  <div className="h-6 w-28 bg-[#F1F5F9] rounded-md" />
                </div>
              ))}
            </div>
          ) : filteredDrivers.length > 0 ? (
            <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                      <th className="py-3 px-4 w-24">Agregar</th>
                      <th className="py-3 px-4">Repartidor</th>
                      <th className="py-3 px-4">Contacto</th>
                      <th className="py-3 px-4">Vehículo y Zona</th>
                      <th className="py-3 px-4">Disponibilidad</th>
                      <th className="py-3 px-4">Estado en Tienda</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9] text-sm">
                    {filteredDrivers.map((driver) => {
                      const isSaving = savingDriverId === driver.id;
                      return (
                        <tr
                          key={driver.id}
                          onClick={() => {
                            if (!isSaving) onToggleAssign(driver, !driver.assignedToStore);
                          }}
                          className={`transition-colors cursor-pointer ${
                            driver.assignedToStore ? 'bg-[#FFF7ED]/35 hover:bg-[#FFF7ED]/65' : 'hover:bg-[#F8FAFC]'
                          }`}
                        >
                          <td className="py-3.5 px-4" onClick={(e) => e.stopPropagation()}>
                            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                              {isSaving ? (
                                <Loader2 className="w-4 h-4 text-[#FF5A00] animate-spin" />
                              ) : (
                                <input
                                  type="checkbox"
                                  checked={driver.assignedToStore}
                                  disabled={isSaving}
                                  onChange={(e) => onToggleAssign(driver, e.target.checked)}
                                  aria-label={`Asignar repartidor ${driver.name} a la tienda`}
                                  className="w-4 h-4 rounded text-[#FF5A00] focus:ring-[#FF5A00] border-[#CBD5E1] cursor-pointer"
                                />
                              )}
                            </label>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="font-bold text-[#0F172A] text-xs sm:text-sm">
                              {driver.name}
                            </div>
                            <div className="text-xs text-[#64748B] tabular-nums">
                              ID #{driver.id}
                              {driver.assignedStoresCount > 0 ? ` · ${driver.assignedStoresCount} ${driver.assignedStoresCount === 1 ? 'tienda' : 'tiendas'}` : ''}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-xs text-[#475569]">
                            <div className="flex flex-col gap-0.5">
                              {driver.phone && (
                                <span className="inline-flex items-center gap-1.5 tabular-nums">
                                  <Phone className="w-3 h-3 text-[#64748B] shrink-0" />
                                  <span>{driver.phone}</span>
                                </span>
                              )}
                              {driver.email && (
                                <span className="inline-flex items-center gap-1.5 text-[#64748B]">
                                  <Mail className="w-3 h-3 text-[#94A3B8] shrink-0" />
                                  <span>{driver.email}</span>
                                </span>
                              )}
                              {!driver.phone && !driver.email && <span className="text-[#94A3B8]">Sin contacto</span>}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-xs text-[#475569]">
                            <div className="flex flex-col gap-0.5">
                              <span>
                                {driver.vehicle || 'Transporte no especificado'}
                                {driver.plate ? ` · ${driver.plate}` : ''}
                              </span>
                              {driver.zone && (
                                <span className="inline-flex items-center gap-1 text-[#64748B]">
                                  <MapPin className="w-3 h-3 text-[#94A3B8] shrink-0" />
                                  <span>{driver.zone}</span>
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            {driver.active ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-xs font-semibold bg-[#ECFDF5] text-[#15803D] border-[#BBF7D0]">
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                <span>Activo</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-xs font-semibold bg-[#F8FAFC] text-[#64748B] border-[#CBD5E1]">
                                <XCircle className="w-3.5 h-3.5 shrink-0" />
                                <span>Inactivo</span>
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            {driver.assignedToStore ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-semibold bg-[#FFF7ED] text-[#C2410C] border-[#FED7AA] tabular-nums">
                                <UserCheck className="w-3.5 h-3.5 shrink-0" />
                                <span>Agregado (#{vendor.id})</span>
                              </span>
                            ) : (
                              <span className="text-xs text-[#64748B]">Disponible para asignar</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Card List */}
              <div className="md:hidden divide-y divide-[#F1F5F9]">
                {filteredDrivers.map((driver) => {
                  const isSaving = savingDriverId === driver.id;
                  return (
                    <div
                      key={driver.id}
                      className={`p-4 space-y-2.5 ${driver.assignedToStore ? 'bg-[#FFF7ED]/30' : ''}`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <label className="flex items-start gap-2.5 cursor-pointer flex-1 min-w-0">
                          {isSaving ? (
                            <Loader2 className="w-4 h-4 text-[#FF5A00] animate-spin mt-0.5 shrink-0" />
                          ) : (
                            <input
                              type="checkbox"
                              checked={driver.assignedToStore}
                              disabled={isSaving}
                              onChange={(e) => onToggleAssign(driver, e.target.checked)}
                              className="w-4 h-4 mt-0.5 rounded text-[#FF5A00] focus:ring-[#FF5A00] border-[#CBD5E1] cursor-pointer shrink-0"
                            />
                          )}
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-[#0F172A] truncate">{driver.name}</div>
                            <div className="text-xs text-[#64748B] tabular-nums">
                              ID #{driver.id}
                              {driver.phone ? ` · ${driver.phone}` : ''}
                            </div>
                          </div>
                        </label>

                        {driver.assignedToStore ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold bg-[#FFF7ED] text-[#C2410C] border-[#FED7AA] shrink-0">
                            <UserCheck className="w-3 h-3" />
                            <span>Agregado</span>
                          </span>
                        ) : (
                          <span className="text-[11px] text-[#64748B] shrink-0">Sin asignar</span>
                        )}
                      </div>

                      <div className="flex items-center justify-between text-xs text-[#64748B] pl-6">
                        <span className="truncate">
                          {driver.vehicle || 'Repartidor'}
                          {driver.zone ? ` · ${driver.zone}` : ''}
                        </span>
                        <span className={driver.active ? 'text-[#15803D] font-semibold' : 'text-[#64748B]'}>
                          {driver.active ? 'Activo' : 'Inactivo'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-8 sm:p-10 text-center max-w-lg mx-auto my-6 space-y-3">
              <div className="w-12 h-12 bg-[#FFF7ED] text-[#EA580C] border border-[#FED7AA] rounded-xl flex items-center justify-center mx-auto">
                <Truck className="w-6 h-6" />
              </div>
              <h3 className="text-sm sm:text-base font-bold text-[#0F172A]">
                {hasActiveFilters
                  ? 'No se encontraron repartidores con ese filtro'
                  : 'No hay repartidores registrados'}
              </h3>
              <p className="text-xs sm:text-sm text-[#64748B]">
                {hasActiveFilters
                  ? 'Prueba limpiando el buscador o seleccionando "Todos" para ver el listado completo.'
                  : 'Cuando existan repartidores registrados en tu tabla de Supabase, aparecerán aquí listos para asignar a tu tienda.'}
              </p>
              <div className="pt-1">
                {hasActiveFilters ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setFilterMode('all');
                    }}
                    className="px-4 py-2 bg-[#FF5A00] hover:bg-[#E64C00] text-white text-xs font-bold rounded-lg transition-colors cursor-pointer"
                  >
                    Limpiar filtros
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onRefresh}
                    disabled={isRefreshing}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-white hover:bg-[#F8FAFC] text-[#0F172A] border border-[#CBD5E1] text-xs font-bold rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {isRefreshing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                    <span>Actualizar lista</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </main>
  );
};
