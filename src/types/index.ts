export interface DokanVendor {
  id: number;
  name: string;
  storeName: string;
  email: string;
  avatar: string;
  banner: string;
  rating: number;
  ratingCount: number;
  storeUrl: string;
  phone: string;
  address: string;
}

export type StockStatus = 'instock' | 'outofstock' | 'onbackorder';

export interface Product {
  id: number;
  vendorId: number;
  name: string;
  slug?: string;
  permalink?: string;
  sku: string;
  regularPrice: number;
  salePrice?: number;
  price: number;
  stockQuantity: number;
  stockStatus: StockStatus;
  manageStock: boolean;
  imageUrl: string;
  imageId?: number;
  category: string;
  categoryId?: number;
  description?: string;
  tags?: string[];
  lastModified?: string;
  isModifiedLocally?: boolean;
  isNew?: boolean;
}

export interface StoreCategory {
  id: number;
  name: string;
  parent: number;
  parentName?: string;
  label: string;
  count: number;
}

export interface WebhookLog {
  id: string;
  timestamp: string;
  url: string;
  event: string;
  status: 'success' | 'failed' | 'pending';
  statusCode: number;
  latencyMs: number;
  productsSentCount: number;
  payload: any;
  responseMessage: string;
}

export interface StoreConfig {
  storeUrl: string;
  consumerKey: string;
  consumerSecret: string;
  webhookUrl: string;
  realtimeSync: boolean;
  currency: string;
  currencySymbol: string;
}

export type StatusFilter = 'all' | 'instock' | 'outofstock' | 'lowstock' | 'modified';
export type SortOption = 'name-asc' | 'name-desc' | 'price-asc' | 'price-desc' | 'stock-asc' | 'stock-desc' | 'id-asc' | 'id-desc';

export type OrderStatus =
  | 'completed'
  | 'processing'
  | 'pending'
  | 'on-hold'
  | 'cancelled'
  | 'refunded'
  | 'failed'
  | string;

export interface OrderLineItem {
  id: number;
  name: string;
  productId: number;
  sku: string;
  quantity: number;
  price: number;
  subtotal: number;
  total: number;
}

export interface StoreOrder {
  id: number;
  number: string;
  vendorId: number;
  status: OrderStatus;
  currency: string;
  dateCreated: string;
  datePaid?: string;
  dateCompleted?: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  shippingAddress?: string;
  paymentMethodTitle: string;
  itemsCount: number;
  lineItems: OrderLineItem[];
  subtotal: number;
  shippingTotal: number;
  discountTotal: number;
  taxTotal: number;
  total: number;
  vendorEarning: number;
  refundTotal: number;
  customerNote?: string;
}

export interface OrdersSummary {
  totalOrders: number;
  completed: number;
  processing: number;
  onHold: number;
  pending: number;
  cancelled: number;
  refunded: number;
  failed: number;
}

export interface DeliveryDriver {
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
