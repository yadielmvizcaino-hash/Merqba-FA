import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Filter,
  Loader2,
  Mail,
  MapPin,
  Package,
  Phone,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  TrendingUp,
  User,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { DokanVendor, OrdersSummary, StoreConfig, StoreOrder } from '../types';

export type FinanceDatePreset = 'all' | 'today' | '7d' | '30d' | 'custom';

export interface OrderPageMetrics {
  grossTotal: number;
  netEarning: number;
  completedTotal: number;
  completedCount: number;
  pendingTotal: number;
  pendingCount: number;
  refundedTotal: number;
  validOrdersCount?: number;
  metricsScope?: 'all' | 'partial' | 'page';
  metricsCount?: number;
  currency: string;
}

interface FinanceViewProps {
  vendor: DokanVendor;
  config: StoreConfig;
  orders: StoreOrder[];
  summary: OrdersSummary | null;
  metrics: OrderPageMetrics;
  loading: boolean;
  isRefreshing: boolean;
  error: string | null;
  page: number;
  totalPages: number;
  totalOrders: number;
  statusFilter: string;
  searchQuery: string;
  datePreset: FinanceDatePreset;
  dateFrom: string;
  dateTo: string;
  onStatusChange: (status: string) => void;
  onSearchChange: (q: string) => void;
  onDatePresetChange: (preset: FinanceDatePreset) => void;
  onDateRangeChange: (from: string, to: string) => void;
  onPageChange: (nextPage: number) => void;
  onRefresh: () => void;
  onExportCsv: () => void;
  onResetFilters: () => void;
  completingOrderId: number | null;
  onCompleteOrder: (order: StoreOrder) => void;
}

interface StatusMeta {
  label: string;
  badgeClass: string;
  icon: React.ComponentType<{ className?: string }>;
}

const STATUS_META_MAP: Record<string, StatusMeta> = {
  completed: {
    label: 'Completado',
    badgeClass: 'bg-[#ECFDF5] text-[#15803D] border-[#BBF7D0]',
    icon: CheckCircle2,
  },
  processing: {
    label: 'Procesando',
    badgeClass: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]',
    icon: Clock,
  },
  'on-hold': {
    label: 'En espera',
    badgeClass: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
    icon: Clock,
  },
  pending: {
    label: 'Pendiente de pago',
    badgeClass: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
    icon: Clock,
  },
  cancelled: {
    label: 'Cancelado',
    badgeClass: 'bg-[#F8FAFC] text-[#475569] border-[#CBD5E1]',
    icon: XCircle,
  },
  refunded: {
    label: 'Reembolsado',
    badgeClass: 'bg-[#F5F3FF] text-[#6D28D9] border-[#DDD6FE]',
    icon: RotateCcw,
  },
  failed: {
    label: 'Fallido',
    badgeClass: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
    icon: AlertCircle,
  },
};

const getStatusMeta = (status: string): StatusMeta => {
  const key = String(status || 'pending').toLowerCase().replace(/^wc-/, '');
  return (
    STATUS_META_MAP[key] || {
      label: status || 'Pendiente',
      badgeClass: 'bg-[#F8FAFC] text-[#475569] border-[#CBD5E1]',
      icon: Clock,
    }
  );
};

const formatCurrency = (amount: number, symbol: string, currencyCode?: string): string => {
  const formatted = Number(amount || 0).toLocaleString('es-ES', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const prefix = symbol || '$';
  if (currencyCode && currencyCode !== 'USD' && prefix === '$') {
    return `${currencyCode} ${formatted}`;
  }
  return `${prefix}${formatted}`;
};

const formatOrderDate = (iso?: string): string => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const formatOrderDateTime = (iso?: string): string => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleString('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const DATE_PRESETS: { id: FinanceDatePreset; label: string }[] = [
  { id: 'all', label: 'Todo' },
  { id: 'today', label: 'Hoy' },
  { id: '7d', label: '7 días' },
  { id: '30d', label: '30 días' },
  { id: 'custom', label: 'Rango' },
];

export const FinanceView: React.FC<FinanceViewProps> = ({
  vendor,
  config,
  orders,
  summary,
  metrics,
  loading,
  isRefreshing,
  error,
  page,
  totalPages,
  totalOrders,
  statusFilter,
  searchQuery,
  datePreset,
  dateFrom,
  dateTo,
  onStatusChange,
  onSearchChange,
  onDatePresetChange,
  onDateRangeChange,
  onPageChange,
  onRefresh,
  onExportCsv,
  onResetFilters,
  completingOrderId,
  onCompleteOrder,
}) => {
  const [selectedOrder, setSelectedOrder] = useState<StoreOrder | null>(null);

  const activeSelectedOrder = selectedOrder
    ? orders.find((o) => o.id === selectedOrder.id) || selectedOrder
    : null;

  const canCompleteOrder = (status: string): boolean => {
    const clean = String(status || '').toLowerCase().replace(/^wc-/, '');
    return clean !== 'completed' && clean !== 'cancelled' && clean !== 'refunded';
  };

  useEffect(() => {
    if (!selectedOrder) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedOrder(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedOrder]);

  const hasActiveFilters =
    statusFilter !== 'all' ||
    searchQuery.trim().length > 0 ||
    datePreset !== 'all' ||
    Boolean(dateFrom) ||
    Boolean(dateTo);

  const displayCurrencySymbol = config.currencySymbol || '$';
  const totalStoreOrdersCount = summary ? summary.totalOrders : totalOrders;
  const completedStoreCount = summary ? summary.completed : metrics.completedCount;
  const pendingStoreCount = summary
    ? summary.processing + summary.onHold + summary.pending
    : metrics.pendingCount;
  const validOrdersCount =
    typeof metrics.validOrdersCount === 'number'
      ? metrics.validOrdersCount
      : orders.filter((o) => !['cancelled', 'failed', 'refunded', 'trash'].includes(String(o.status || '').toLowerCase())).length;
  const scopeLabel =
    metrics.metricsScope === 'partial'
      ? `(Últimos ${metrics.metricsCount || orders.length})`
      : metrics.metricsScope === 'page'
        ? `(Pág. ${page})`
        : hasActiveFilters
          ? '(Filtrado)'
          : '';

  return (
    <main className="max-w-[2400px] mx-auto px-3 sm:px-6 lg:px-8 py-5 w-full flex-1 space-y-5">
      {/* Page Title & Store Scope Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-[#0F172A] tracking-tight">
            Ventas y Finanzas de {vendor.storeName}
          </h2>
          <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
            Resumen financiero en tiempo real · {totalStoreOrdersCount.toLocaleString('es-ES')} pedidos registrados en esta tienda
            {hasActiveFilters ? ` · ${totalOrders.toLocaleString('es-ES')} coinciden con el filtro` : ''}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading || isRefreshing}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-[#F8FAFC] active:bg-[#F1F5F9] text-[#0F172A] border border-[#CBD5E1] hover:border-[#94A3B8] text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
            title="Actualizar registros de ventas desde la tienda"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#EA580C] ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>

          <button
            type="button"
            onClick={onExportCsv}
            disabled={orders.length === 0 || loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#FF5A00] hover:bg-[#E64C00] active:bg-[#CC4400] text-white text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
            title="Descargar las ventas visibles en formato CSV para contabilidad"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exportar CSV ({orders.length})</span>
          </button>
        </div>
      </div>

      {/* Global Store Status Breakdown Line (Zero-pill clean inline metadata) */}
      {summary && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-[#475569] bg-white border border-[#E2E8F0] rounded-xl px-4 py-2.5">
          <span className="font-semibold text-[#0F172A]">Balance histórico de pedidos:</span>
          <span className="tabular-nums">
            <strong className="text-[#15803D]">{summary.completed}</strong> completados
          </span>
          <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
          <span className="tabular-nums">
            <strong className="text-[#1D4ED8]">{summary.processing}</strong> procesando
          </span>
          <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
          <span className="tabular-nums">
            <strong className="text-[#B45309]">{summary.onHold + summary.pending}</strong> pendientes / en espera
          </span>
          <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
          <span className="tabular-nums">
            <strong className="text-[#475569]">{summary.cancelled}</strong> cancelados
          </span>
          <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
          <span className="tabular-nums">
            <strong className="text-[#6D28D9]">{summary.refunded}</strong> reembolsados
          </span>
          {summary.failed > 0 && (
            <>
              <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
              <span className="tabular-nums">
                <strong className="text-[#B91C1C]">{summary.failed}</strong> fallidos
              </span>
            </>
          )}
        </div>
      )}

      {/* 4 KPI Summary Cards (Flat 1px borders, no accent stripes, tabular-nums) */}
      {loading && orders.length === 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="bg-white border border-[#E2E8F0] rounded-xl p-4 space-y-2.5 animate-pulse">
              <div className="h-3 w-28 bg-[#E2E8F0] rounded" />
              <div className="h-7 w-36 bg-[#F1F5F9] rounded" />
              <div className="h-3 w-40 bg-[#F1F5F9] rounded" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {/* Card 1: Ventas Brutas */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                Ventas Brutas {scopeLabel}
              </span>
              <TrendingUp className="w-4 h-4 text-[#FF5A00] shrink-0" />
            </div>
            <div className="mt-2 text-2xl font-extrabold text-[#0F172A] tabular-nums tracking-tight">
              {formatCurrency(metrics.grossTotal, displayCurrencySymbol, metrics.currency)}
            </div>
            <p className="mt-1 text-xs text-[#64748B] tabular-nums">
              {validOrdersCount} {validOrdersCount === 1 ? 'pedido válido' : 'pedidos válidos'} · excluye cancelados y reembolsos
              {metrics.refundedTotal > 0 ? ` · Reembolsos: ${formatCurrency(metrics.refundedTotal, displayCurrencySymbol, metrics.currency)}` : ''}
            </p>
          </div>

          {/* Card 2: Ganancia Neta Tienda */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                Ganancia Neta Tienda {scopeLabel}
              </span>
              <Wallet className="w-4 h-4 text-[#0F172A] shrink-0" />
            </div>
            <div className="mt-2 text-2xl font-extrabold text-[#0F172A] tabular-nums tracking-tight">
              {formatCurrency(metrics.netEarning, displayCurrencySymbol, metrics.currency)}
            </div>
            <p className="mt-1 text-xs text-[#64748B] tabular-nums">
              Ingreso neto asignado al comercio tras comisiones
            </p>
          </div>

          {/* Card 3: Completados */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                Pedidos Completados
              </span>
              <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />
            </div>
            <div className="mt-2 text-2xl font-extrabold text-[#15803D] tabular-nums tracking-tight">
              {formatCurrency(metrics.completedTotal, displayCurrencySymbol, metrics.currency)}
            </div>
            <p className="mt-1 text-xs text-[#64748B] tabular-nums">
              {metrics.metricsScope === 'all' && !hasActiveFilters
                ? `${metrics.completedCount} completados en esta tienda`
                : metrics.metricsScope === 'all'
                  ? `${metrics.completedCount} en este filtro · ${completedStoreCount} totales en tienda`
                  : `${metrics.completedCount} en esta vista · ${completedStoreCount} totales en tienda`}
            </p>
          </div>

          {/* Card 4: En Proceso / Pendientes */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                En Proceso / Pendientes
              </span>
              <Clock className="w-4 h-4 text-[#D97706] shrink-0" />
            </div>
            <div className="mt-2 text-2xl font-extrabold text-[#B45309] tabular-nums tracking-tight">
              {formatCurrency(metrics.pendingTotal, displayCurrencySymbol, metrics.currency)}
            </div>
            <p className="mt-1 text-xs text-[#64748B] tabular-nums">
              {metrics.metricsScope === 'all' && !hasActiveFilters
                ? `${metrics.pendingCount} activos por cerrar`
                : metrics.metricsScope === 'all'
                  ? `${metrics.pendingCount} en este filtro · ${pendingStoreCount} activos en tienda`
                  : `${metrics.pendingCount} en esta vista · ${pendingStoreCount} activos por cerrar`}
            </p>
          </div>
        </div>
      )}

      {/* Filter Toolbar */}
      <section
        aria-label="Filtros de ventas"
        className="bg-white border border-[#E2E8F0] rounded-xl p-3 sm:p-4 space-y-3"
      >
        <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
          {/* Search Input */}
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Buscar por # de pedido, cliente o producto..."
              aria-label="Buscar ventas por número de pedido, cliente o producto"
              className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:bg-white focus:border-[#FF5A00] transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                aria-label="Limpiar búsqueda"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Status Select */}
          <div className="flex items-center gap-2">
            <div className="relative w-full sm:w-48">
              <Filter className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                value={statusFilter}
                onChange={(e) => onStatusChange(e.target.value)}
                aria-label="Filtrar por estado del pedido"
                className="w-full pl-8 pr-3 py-2 text-xs sm:text-sm font-medium bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#FF5A00] cursor-pointer"
              >
                <option value="all">Todos los estados</option>
                <option value="completed">Completado</option>
                <option value="processing">Procesando</option>
                <option value="on-hold">En espera</option>
                <option value="pending">Pendiente de pago</option>
                <option value="cancelled">Cancelado</option>
                <option value="refunded">Reembolsado</option>
                <option value="failed">Fallido</option>
              </select>
            </div>
          </div>

          {/* Date Preset Buttons */}
          <div
            role="group"
            aria-label="Rango de fechas"
            className="flex items-center gap-1 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-1 overflow-x-auto scrollbar-none shrink-0"
          >
            {DATE_PRESETS.map((preset) => {
              const active = datePreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onDatePresetChange(preset.id)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white text-[#0F172A] border border-[#CBD5E1]'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-semibold text-[#64748B] hover:text-[#0F172A] hover:bg-[#F8FAFC] border border-transparent hover:border-[#E2E8F0] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <X className="w-3.5 h-3.5" />
              <span>Limpiar filtros</span>
            </button>
          )}
        </div>

        {/* Custom Date Range Pickers */}
        {datePreset === 'custom' && (
          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#F1F5F9]">
            <div className="flex items-center gap-2 text-xs text-[#475569]">
              <Calendar className="w-3.5 h-3.5 text-[#64748B]" />
              <label htmlFor="finance-date-from" className="font-semibold">
                Desde:
              </label>
              <input
                id="finance-date-from"
                type="date"
                value={dateFrom}
                onChange={(e) => onDateRangeChange(e.target.value, dateTo)}
                className="px-2.5 py-1.5 text-xs bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-[#0F172A] focus:outline-none focus:border-[#FF5A00] tabular-nums"
              />
            </div>
            <div className="flex items-center gap-2 text-xs text-[#475569]">
              <label htmlFor="finance-date-to" className="font-semibold">
                Hasta:
              </label>
              <input
                id="finance-date-to"
                type="date"
                value={dateTo}
                onChange={(e) => onDateRangeChange(dateFrom, e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg text-[#0F172A] focus:outline-none focus:border-[#FF5A00] tabular-nums"
              />
            </div>
          </div>
        )}
      </section>

      {/* Error State Banner */}
      {error && (
        <div
          role="alert"
          className="bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-[#B91C1C] shrink-0 mt-0.5" />
            <div>
              <p className="text-xs sm:text-sm font-bold text-[#991B1B]">
                No se pudieron cargar las ventas registradas
              </p>
              <p className="text-xs text-[#B91C1C] mt-0.5">{error}</p>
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
      )}

      {/* Orders Table & Mobile List */}
      {loading && orders.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
          <div className="divide-y divide-[#F1F5F9]">
            {[0, 1, 2, 3, 4, 5].map((row) => (
              <div key={row} className="px-4 py-3.5 flex items-center justify-between gap-4 animate-pulse">
                <div className="flex items-center gap-4">
                  <div className="h-4 w-16 bg-[#E2E8F0] rounded" />
                  <div className="space-y-1.5">
                    <div className="h-3.5 w-36 bg-[#E2E8F0] rounded" />
                    <div className="h-3 w-24 bg-[#F1F5F9] rounded" />
                  </div>
                </div>
                <div className="h-6 w-24 bg-[#F1F5F9] rounded-md" />
                <div className="h-4 w-20 bg-[#E2E8F0] rounded" />
              </div>
            ))}
          </div>
        </div>
      ) : orders.length > 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  <th className="py-3 px-4">Pedido</th>
                  <th className="py-3 px-4">Fecha</th>
                  <th className="py-3 px-4">Cliente y Pago</th>
                  <th className="py-3 px-4">Artículos</th>
                  <th className="py-3 px-4">Estado</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4 text-right">Ganancia Tienda</th>
                  <th className="py-3 px-4 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-sm">
                {orders.map((order) => {
                  const statusMeta = getStatusMeta(order.status);
                  const StatusIcon = statusMeta.icon;
                  const firstProduct = order.lineItems[0]?.name;
                  return (
                    <tr
                      key={order.id}
                      onClick={() => setSelectedOrder(order)}
                      className="hover:bg-[#FFF7ED]/50 transition-colors cursor-pointer group"
                    >
                      <td className="py-3.5 px-4 font-bold text-[#0F172A] tabular-nums whitespace-nowrap">
                        #{order.number}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#475569] tabular-nums whitespace-nowrap">
                        <div>{formatOrderDate(order.dateCreated)}</div>
                        <div className="text-[11px] text-[#94A3B8]">
                          {order.datePaid ? 'Pagado' : 'Sin pago confirmado'}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 max-w-[260px]">
                        <div className="font-semibold text-[#0F172A] truncate text-xs sm:text-sm">
                          {order.customerName}
                        </div>
                        <div className="text-xs text-[#64748B] truncate">
                          {order.paymentMethodTitle}
                          {order.customerEmail ? ` · ${order.customerEmail}` : ''}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 max-w-[240px]">
                        <div className="text-xs font-semibold text-[#0F172A] tabular-nums">
                          {order.itemsCount} {order.itemsCount === 1 ? 'artículo' : 'artículos'}
                        </div>
                        {firstProduct && (
                          <div className="text-xs text-[#64748B] truncate">
                            {firstProduct}
                            {order.lineItems.length > 1 ? ` +${order.lineItems.length - 1} más` : ''}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-semibold ${statusMeta.badgeClass}`}
                        >
                          <StatusIcon className="w-3.5 h-3.5 shrink-0" />
                          <span>{statusMeta.label}</span>
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-bold text-[#0F172A] tabular-nums whitespace-nowrap">
                        {formatCurrency(order.total, displayCurrencySymbol, order.currency)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-semibold text-[#15803D] tabular-nums whitespace-nowrap">
                        {formatCurrency(order.vendorEarning, displayCurrencySymbol, order.currency)}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {canCompleteOrder(order.status) && (
                            <button
                              type="button"
                              disabled={completingOrderId === order.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                onCompleteOrder(order);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-white bg-[#16A34A] hover:bg-[#15803D] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
                              title={`Marcar pedido #${order.number} como completado`}
                            >
                              {completingOrderId === order.id ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <CheckCircle2 className="w-3 h-3" />
                              )}
                              <span>Completar</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedOrder(order);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#475569] group-hover:text-[#EA580C] bg-[#F8FAFC] group-hover:bg-white border border-[#E2E8F0] group-hover:border-[#FED7AA] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <span>Ver</span>
                            <ExternalLink className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Card List */}
          <div className="md:hidden divide-y divide-[#F1F5F9]">
            {orders.map((order) => {
              const statusMeta = getStatusMeta(order.status);
              const StatusIcon = statusMeta.icon;
              const completable = canCompleteOrder(order.status);
              return (
                <div
                  key={order.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedOrder(order)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedOrder(order);
                    }
                  }}
                  className="w-full text-left p-4 hover:bg-[#FFF7ED]/40 transition-colors cursor-pointer space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[#0F172A] tabular-nums">
                      Pedido #{order.number}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold ${statusMeta.badgeClass}`}
                    >
                      <StatusIcon className="w-3 h-3 shrink-0" />
                      <span>{statusMeta.label}</span>
                    </span>
                  </div>

                  <div className="text-xs text-[#475569] truncate">
                    <strong className="text-[#0F172A]">{order.customerName}</strong> ·{' '}
                    {formatOrderDate(order.dateCreated)} · {order.itemsCount}{' '}
                    {order.itemsCount === 1 ? 'artículo' : 'artículos'}
                  </div>

                  <div className="flex items-center justify-between pt-1 text-xs gap-2">
                    <span className="text-[#64748B] truncate">{order.paymentMethodTitle}</span>
                    <div className="flex items-center gap-2.5 tabular-nums shrink-0">
                      <span className="font-bold text-[#0F172A]">
                        Total: {formatCurrency(order.total, displayCurrencySymbol, order.currency)}
                      </span>
                      <span className="font-semibold text-[#15803D]">
                        Neto: {formatCurrency(order.vendorEarning, displayCurrencySymbol, order.currency)}
                      </span>
                    </div>
                  </div>

                  {completable && (
                    <div className="pt-1 flex justify-end">
                      <button
                        type="button"
                        disabled={completingOrderId === order.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          onCompleteOrder(order);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-[#16A34A] hover:bg-[#15803D] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
                      >
                        {completingOrderId === order.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        )}
                        <span>Completar pedido</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Pagination Bar */}
          <div className="border-t border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <span className="text-xs text-[#64748B] tabular-nums">
              Página <strong className="text-[#0F172A]">{page}</strong> de{' '}
              <strong className="text-[#0F172A]">{Math.max(1, totalPages)}</strong> ·{' '}
              {totalOrders.toLocaleString('es-ES')} {totalOrders === 1 ? 'pedido' : 'pedidos'}
            </span>

            {totalPages > 1 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onPageChange(page - 1)}
                  disabled={page <= 1 || loading}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#0F172A] bg-white hover:bg-[#FFF7ED] border border-[#CBD5E1] hover:border-[#FF5A00] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Anterior</span>
                </button>
                <button
                  type="button"
                  onClick={() => onPageChange(page + 1)}
                  disabled={page >= totalPages || loading}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#0F172A] bg-white hover:bg-[#FFF7ED] border border-[#CBD5E1] hover:border-[#FF5A00] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <span>Siguiente</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Empty State differentiating active filter vs zero sales */
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-8 sm:p-10 text-center max-w-lg mx-auto my-6 space-y-3">
          <div className="w-12 h-12 bg-[#FFF7ED] text-[#EA580C] border border-[#FED7AA] rounded-xl flex items-center justify-center mx-auto">
            <FileSpreadsheet className="w-6 h-6" />
          </div>
          <h3 className="text-sm sm:text-base font-bold text-[#0F172A]">
            {hasActiveFilters
              ? 'No hay ventas que coincidan con tus filtros'
              : `Aún no hay ventas registradas en ${vendor.storeName}`}
          </h3>
          <p className="text-xs sm:text-sm text-[#64748B]">
            {hasActiveFilters
              ? 'Prueba ajustando el estado, el rango de fechas o la búsqueda para ver otros pedidos.'
              : 'Cuando tu tienda reciba pedidos, aparecerán aquí con su estado, monto total y ganancia neta.'}
          </p>
          <div className="pt-1 flex items-center justify-center gap-2">
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={onResetFilters}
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
                <span>Actualizar ventas</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Order Detail Slide-Over Drawer */}
      {activeSelectedOrder && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#0F172A]/50 backdrop-blur-[1px]"
          onClick={() => setSelectedOrder(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="order-detail-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white h-full border-l border-[#E2E8F0] shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Drawer Header */}
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-3 bg-[#F8FAFC]">
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h3 id="order-detail-title" className="text-base font-extrabold text-[#0F172A] tabular-nums">
                    Pedido #{activeSelectedOrder.number}
                  </h3>
                  {(() => {
                    const meta = getStatusMeta(activeSelectedOrder.status);
                    const Icon = meta.icon;
                    return (
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-xs font-semibold ${meta.badgeClass}`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{meta.label}</span>
                      </span>
                    );
                  })()}
                </div>
                <p className="text-xs text-[#64748B] mt-0.5 tabular-nums">
                  Creado: {formatOrderDateTime(activeSelectedOrder.dateCreated)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="p-2 text-[#64748B] hover:text-[#0F172A] hover:bg-white rounded-lg border border-transparent hover:border-[#E2E8F0] transition-colors cursor-pointer"
                aria-label="Cerrar detalle del pedido"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Drawer Scroll Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* Financial Breakdown */}
              <section className="border border-[#E2E8F0] rounded-xl p-4 space-y-2.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#64748B] flex items-center gap-1.5">
                  <Receipt className="w-3.5 h-3.5 text-[#FF5A00]" />
                  <span>Desglose financiero</span>
                </h4>

                <div className="space-y-1.5 text-xs sm:text-sm tabular-nums">
                  <div className="flex items-center justify-between text-[#475569]">
                    <span>Subtotal de artículos</span>
                    <span>{formatCurrency(activeSelectedOrder.subtotal, displayCurrencySymbol, activeSelectedOrder.currency)}</span>
                  </div>
                  <div className="flex items-center justify-between text-[#475569]">
                    <span>Envío</span>
                    <span>{formatCurrency(activeSelectedOrder.shippingTotal, displayCurrencySymbol, activeSelectedOrder.currency)}</span>
                  </div>
                  {activeSelectedOrder.discountTotal > 0 && (
                    <div className="flex items-center justify-between text-[#15803D]">
                      <span>Descuentos</span>
                      <span>-{formatCurrency(activeSelectedOrder.discountTotal, displayCurrencySymbol, activeSelectedOrder.currency)}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between text-[#475569]">
                    <span>Impuestos</span>
                    <span>{formatCurrency(activeSelectedOrder.taxTotal, displayCurrencySymbol, activeSelectedOrder.currency)}</span>
                  </div>
                  {activeSelectedOrder.refundTotal > 0 && (
                    <div className="flex items-center justify-between text-[#6D28D9]">
                      <span>Reembolsos</span>
                      <span>-{formatCurrency(activeSelectedOrder.refundTotal, displayCurrencySymbol, activeSelectedOrder.currency)}</span>
                    </div>
                  )}
                  <div className="pt-2 mt-2 border-t border-[#E2E8F0] flex items-center justify-between font-bold text-[#0F172A]">
                    <span>Total del pedido</span>
                    <span>{formatCurrency(activeSelectedOrder.total, displayCurrencySymbol, activeSelectedOrder.currency)}</span>
                  </div>
                  <div className="flex items-center justify-between font-bold text-[#15803D]">
                    <span>Ganancia neta de {vendor.storeName}</span>
                    <span>{formatCurrency(activeSelectedOrder.vendorEarning, displayCurrencySymbol, activeSelectedOrder.currency)}</span>
                  </div>
                </div>
              </section>

              {/* Customer & Payment Details */}
              <section className="border border-[#E2E8F0] rounded-xl p-4 space-y-2.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#64748B] flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-[#FF5A00]" />
                  <span>Cliente y pago</span>
                </h4>
                <div className="space-y-2 text-xs sm:text-sm text-[#334155]">
                  <div className="flex items-center gap-2">
                    <User className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                    <span className="font-semibold text-[#0F172A]">{activeSelectedOrder.customerName}</span>
                  </div>
                  {activeSelectedOrder.customerEmail && (
                    <div className="flex items-center gap-2">
                      <Mail className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                      <span className="break-all">{activeSelectedOrder.customerEmail}</span>
                    </div>
                  )}
                  {activeSelectedOrder.customerPhone && (
                    <div className="flex items-center gap-2 tabular-nums">
                      <Phone className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                      <span>{activeSelectedOrder.customerPhone}</span>
                    </div>
                  )}
                  {activeSelectedOrder.shippingAddress && (
                    <div className="flex items-start gap-2">
                      <MapPin className="w-3.5 h-3.5 text-[#64748B] shrink-0 mt-0.5" />
                      <span>{activeSelectedOrder.shippingAddress}</span>
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <CreditCard className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                    <span>
                      {activeSelectedOrder.paymentMethodTitle}
                      {activeSelectedOrder.datePaid ? ` · Pagado el ${formatOrderDateTime(activeSelectedOrder.datePaid)}` : ''}
                    </span>
                  </div>
                  {activeSelectedOrder.dateCompleted && (
                    <div className="flex items-center gap-2 text-[#15803D]">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Completado el {formatOrderDateTime(activeSelectedOrder.dateCompleted)}</span>
                    </div>
                  )}
                </div>

                {activeSelectedOrder.customerNote && (
                  <div className="mt-2 pt-2.5 border-t border-[#F1F5F9] text-xs text-[#475569]">
                    <span className="font-semibold text-[#0F172A]">Nota del cliente: </span>
                    {activeSelectedOrder.customerNote}
                  </div>
                )}
              </section>

              {/* Line Items */}
              <section className="border border-[#E2E8F0] rounded-xl overflow-hidden">
                <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#64748B] flex items-center gap-1.5">
                    <Package className="w-3.5 h-3.5 text-[#FF5A00]" />
                    <span>Artículos vendidos ({activeSelectedOrder.itemsCount})</span>
                  </h4>
                </div>
                <div className="divide-y divide-[#F1F5F9]">
                  {activeSelectedOrder.lineItems.length > 0 ? (
                    activeSelectedOrder.lineItems.map((item, idx) => (
                      <div key={`${item.id}-${idx}`} className="px-4 py-3 flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-semibold text-[#0F172A] break-words">
                            {item.name}
                          </div>
                          <div className="text-xs text-[#64748B] mt-0.5 tabular-nums">
                            Cantidad: {item.quantity} · Unitario:{' '}
                            {formatCurrency(item.price, displayCurrencySymbol, activeSelectedOrder.currency)}
                            {item.sku ? ` · SKU: ${item.sku}` : ''}
                          </div>
                        </div>
                        <div className="text-xs sm:text-sm font-bold text-[#0F172A] tabular-nums shrink-0">
                          {formatCurrency(item.total, displayCurrencySymbol, activeSelectedOrder.currency)}
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="px-4 py-4 text-xs text-[#64748B]">
                      Sin detalle de artículos disponible para este pedido.
                    </div>
                  )}
                </div>
              </section>
            </div>

            {/* Drawer Footer Action */}
            {canCompleteOrder(activeSelectedOrder.status) && (
              <div className="px-5 py-3.5 border-t border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={completingOrderId === activeSelectedOrder.id}
                  onClick={() => onCompleteOrder(activeSelectedOrder)}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#16A34A] hover:bg-[#15803D] text-white text-xs sm:text-sm font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  {completingOrderId === activeSelectedOrder.id ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  <span>
                    {completingOrderId === activeSelectedOrder.id ? 'Completando pedido...' : 'Marcar como completado'}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
};
