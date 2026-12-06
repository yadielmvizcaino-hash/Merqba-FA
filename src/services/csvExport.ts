import { Product, DokanVendor, StoreConfig, StoreOrder } from '../types';

export interface CsvExportResult {
  filename: string;
  count: number;
}

const CSV_SEPARATOR = ';';

/**
 * Strips stray HTML tags, decodes common entities, and collapses line breaks
 * so Excel never splits a single product/order row across multiple lines.
 */
const cleanTextForCsv = (raw: string): string => {
  return raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#8211;|&ndash;/g, '-')
    .replace(/&#8212;|&mdash;/g, '-')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
};

/**
 * Formats a cell cleanly for Microsoft Office Excel (Spanish locale using `;` separator)
 * without wrapping every plain number/word in unnecessary quotes, while still preventing formula injection.
 */
const formatCsvCell = (value: string | number | boolean | null | undefined): string => {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '';
  }

  let text = cleanTextForCsv(String(value));
  if (!text) return '';

  // Guard against spreadsheet formula injection for non-numeric strings
  const isNegativeNumber = /^-\d+([.,]\d+)?$/.test(text);
  if (!isNegativeNumber && /^[=+@]/.test(text)) {
    text = `'${text}`;
  } else if (!isNegativeNumber && text.startsWith('-')) {
    text = `'${text}`;
  }

  if (text.includes(CSV_SEPARATOR) || text.includes('"') || text.includes('\n') || text.includes('\r')) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
};

const buildSlug = (name: string): string =>
  name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'tienda';

const downloadCsvFile = (csvLines: string[], filename: string) => {
  const csvContent = csvLines.join('\r\n');
  // UTF-8 BOM (\uFEFF) ensures Microsoft Office Excel renders Spanish accents properly
  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

/**
 * Exports the filtered product list for the logged-in vendor to a clean Excel-ready CSV file.
 */
export const exportProductsToCsv = (
  products: Product[],
  vendor: DokanVendor,
  config: StoreConfig
): CsvExportResult => {
  const headers = [
    'Producto',
    'SKU',
    'Categoría',
    `Precio Venta (${config.currencySymbol})`,
    `Precio Regular (${config.currencySymbol})`,
    `Precio Oferta (${config.currencySymbol})`,
    'Stock',
    'Disponibilidad',
    'Tienda',
    'Fecha de Exportación',
  ];

  const exportDate = new Date()
    .toLocaleString('es-ES', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
    .replace(',', '');

  const rows = products.map((p) =>
    [
      formatCsvCell(p.name),
      formatCsvCell(p.sku),
      formatCsvCell(p.category),
      formatCsvCell(p.price.toFixed(2)),
      formatCsvCell(p.regularPrice.toFixed(2)),
      formatCsvCell(p.salePrice !== undefined ? p.salePrice.toFixed(2) : ''),
      formatCsvCell(p.stockQuantity),
      formatCsvCell(p.stockStatus === 'instock' && p.stockQuantity > 0 ? 'En Stock' : 'Agotado'),
      formatCsvCell(vendor.storeName),
      formatCsvCell(exportDate),
    ].join(CSV_SEPARATOR)
  );

  const lines = [headers.map((h) => formatCsvCell(h)).join(CSV_SEPARATOR), ...rows];

  const now = new Date();
  const dateStamp = now.toISOString().slice(0, 10);
  const timeStamp = now.toTimeString().slice(0, 5).replace(':', '');
  const filename = `catalogo_${buildSlug(vendor.storeName)}_${dateStamp}_${timeStamp}.csv`;

  downloadCsvFile(lines, filename);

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
    'Pedido',
    'Fecha',
    'Estado',
    'Cliente',
    'Método de Pago',
    'Artículos',
    'Productos',
    'Subtotal',
    'Envío',
    'Descuentos',
    'Total Pedido',
    'Ganancia Tienda',
    'Moneda',
    'Tienda',
  ];

  const formatDate = (iso?: string) => {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    return d
      .toLocaleString('es-ES', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      })
      .replace(',', '');
  };

  const rows = orders.map((o) =>
    [
      formatCsvCell(`#${o.number}`),
      formatCsvCell(formatDate(o.dateCreated)),
      formatCsvCell(ORDER_STATUS_LABELS[o.status] || o.status),
      formatCsvCell(o.customerName),
      formatCsvCell(o.paymentMethodTitle),
      formatCsvCell(o.itemsCount),
      formatCsvCell(o.lineItems.map((li) => `${li.quantity}x ${cleanTextForCsv(li.name)}`).join(', ')),
      formatCsvCell(o.subtotal.toFixed(2)),
      formatCsvCell(o.shippingTotal.toFixed(2)),
      formatCsvCell(o.discountTotal.toFixed(2)),
      formatCsvCell(o.total.toFixed(2)),
      formatCsvCell(o.vendorEarning.toFixed(2)),
      formatCsvCell(o.currency),
      formatCsvCell(vendor.storeName),
    ].join(CSV_SEPARATOR)
  );

  const lines = [headers.map((h) => formatCsvCell(h)).join(CSV_SEPARATOR), ...rows];

  const now = new Date();
  const dateStamp = now.toISOString().slice(0, 10);
  const timeStamp = now.toTimeString().slice(0, 5).replace(':', '');
  const filename = `finanzas_${buildSlug(vendor.storeName)}_${dateStamp}_${timeStamp}.csv`;

  downloadCsvFile(lines, filename);

  return {
    filename,
    count: orders.length,
  };
};
