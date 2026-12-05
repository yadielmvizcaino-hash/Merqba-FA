import { Product, DokanVendor, StoreConfig, StoreOrder } from '../types';

export interface CsvExportResult {
  filename: string;
  count: number;
}

/**
 * Escapes a cell value for standard CSV compliance (RFC 4180) and prevents CSV formula injection.
 */
const escapeCsvCell = (value: string | number | boolean | null | undefined): string => {
  if (value === null || value === undefined) return '""';
  let stringValue = String(value);
  if (/^[=+\-@\t\r]/.test(stringValue)) {
    stringValue = `'${stringValue}`;
  }
  if (stringValue.includes(',') || stringValue.includes('"') || stringValue.includes('\n') || stringValue.includes('\r')) {
    return `"${stringValue.replace(/"/g, '""')}"`;
  }
  return `"${stringValue}"`;
};

/**
 * Exports the filtered product list for the logged-in vendor to a CSV file for offline audits.
 */
export const exportProductsToCsv = (
  products: Product[],
  vendor: DokanVendor,
  config: StoreConfig
): CsvExportResult => {
  const headers = [
    'ID Producto',
    'Nombre del Producto',
    'SKU',
    'Categoría',
    `Precio Venta (${config.currencySymbol})`,
    `Precio Regular (${config.currencySymbol})`,
    `Precio Rebajado (${config.currencySymbol})`,
    'Cantidad en Stock',
    'Estado de Stock',
    'Gestiona Inventario',
    'Estado de Sincronización',
    'Etiquetas',
    'ID Vendedor',
    'Tienda / Negocio',
    'Email Vendedor',
    'URL Imagen',
    'Fecha de Auditoría',
  ];

  const exportDate = new Date().toLocaleString('es-ES', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const rows = products.map((p) => [
    escapeCsvCell(p.id),
    escapeCsvCell(p.name),
    escapeCsvCell(p.sku),
    escapeCsvCell(p.category),
    escapeCsvCell(p.price.toFixed(2)),
    escapeCsvCell(p.regularPrice.toFixed(2)),
    escapeCsvCell(p.salePrice !== undefined ? p.salePrice.toFixed(2) : ''),
    escapeCsvCell(p.stockQuantity),
    escapeCsvCell(p.stockStatus === 'instock' && p.stockQuantity > 0 ? 'En Stock' : 'Agotado'),
    escapeCsvCell(p.manageStock ? 'Sí' : 'No'),
    escapeCsvCell(p.isModifiedLocally ? 'Cambio Local Pendiente' : 'Sincronizado'),
    escapeCsvCell((p.tags || []).join(', ')),
    escapeCsvCell(vendor.id),
    escapeCsvCell(vendor.storeName),
    escapeCsvCell(vendor.email),
    escapeCsvCell(p.imageUrl),
    escapeCsvCell(exportDate),
  ]);

  const csvContent = [headers.map((h) => `"${h}"`).join(','), ...rows.map((r) => r.join(','))].join('\r\n');

  // Prepend UTF-8 BOM (\uFEFF) for Microsoft Excel compatibility with accents and international characters
  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });

  // Generate safe filename with store name and current date/time
  const storeSlug = vendor.storeName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

  const now = new Date();
  const dateStamp = now.toISOString().slice(0, 10);
  const timeStamp = now.toTimeString().slice(0, 5).replace(':', '');
  const filename = `merqba_fa_auditoria_${storeSlug}_${dateStamp}_${timeStamp}.csv`;

  // Trigger browser file download
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return {
    filename,
    count: products.length,
  };
};

const ORDER_STATUS_LABELS: Record<string, string> = {
  completed: 'Completado',
  processing: 'Procesando',
  pending: 'Pendiente de pago',
  'on-hold': 'En espera',
  cancelled: 'Cancelado',
  refunded: 'Reembolsado',
  failed: 'Fallido',
};

export const exportOrdersToCsv = (
  orders: StoreOrder[],
  vendor: DokanVendor
): CsvExportResult => {
  const headers = [
    '# Pedido',
    'ID Interno',
    'Fecha de Creación',
    'Fecha de Pago',
    'Estado',
    'Cliente',
    'Correo Cliente',
    'Método de Pago',
    'Cantidad de Artículos',
    'Productos',
    'Subtotal',
    'Envío',
    'Descuentos',
    'Impuestos',
    'Reembolso',
    'Total Pedido',
    'Ganancia Neta Tienda',
    'Moneda',
    'Tienda',
  ];

  const formatDate = (iso?: string) => {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    return d.toLocaleString('es-ES', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const rows = orders.map((o) => [
    escapeCsvCell(`#${o.number}`),
    escapeCsvCell(o.id),
    escapeCsvCell(formatDate(o.dateCreated)),
    escapeCsvCell(formatDate(o.datePaid)),
    escapeCsvCell(ORDER_STATUS_LABELS[o.status] || o.status),
    escapeCsvCell(o.customerName),
    escapeCsvCell(o.customerEmail),
    escapeCsvCell(o.paymentMethodTitle),
    escapeCsvCell(o.itemsCount),
    escapeCsvCell(o.lineItems.map((li) => `${li.quantity}x ${li.name}`).join(' | ')),
    escapeCsvCell(o.subtotal.toFixed(2)),
    escapeCsvCell(o.shippingTotal.toFixed(2)),
    escapeCsvCell(o.discountTotal.toFixed(2)),
    escapeCsvCell(o.taxTotal.toFixed(2)),
    escapeCsvCell(o.refundTotal.toFixed(2)),
    escapeCsvCell(o.total.toFixed(2)),
    escapeCsvCell(o.vendorEarning.toFixed(2)),
    escapeCsvCell(o.currency),
    escapeCsvCell(vendor.storeName),
  ]);

  const csvContent = [headers.map((h) => `"${h}"`).join(','), ...rows.map((r) => r.join(','))].join('\r\n');
  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });

  const storeSlug = vendor.storeName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

  const now = new Date();
  const dateStamp = now.toISOString().slice(0, 10);
  const timeStamp = now.toTimeString().slice(0, 5).replace(':', '');
  const filename = `merqba_finanzas_${storeSlug}_${dateStamp}_${timeStamp}.csv`;

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return {
    filename,
    count: orders.length,
  };
};

