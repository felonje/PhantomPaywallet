/**
 * Invoice Utilities for PhantomPay Business Accounts
 * Handles invoice generation, calculations, and management
 */

import { BusinessInvoice, InvoiceItem } from '../types/business';

/**
 * Generate invoice number with date-based format
 * Format: INV-YYYYMMDD-XXXX
 */
export const generateInvoiceNumber = (): string => {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const random = Math.floor(1000 + Math.random() * 9000);
  
  return `INV-${year}${month}${day}-${random}`;
};

/**
 * Calculate invoice line item total
 */
export const calculateLineItemTotal = (item: InvoiceItem): number => {
  return item.quantity * item.unitPrice;
};

/**
 * Calculate invoice subtotal from all items
 */
export const calculateInvoiceSubtotal = (items: InvoiceItem[]): number => {
  return items.reduce((sum, item) => sum + calculateLineItemTotal(item), 0);
};

/**
 * Calculate tax amount
 */
export const calculateTaxAmount = (subtotal: number, taxRate: number): number => {
  return subtotal * (taxRate / 100);
};

/**
 * Calculate invoice total
 */
export const calculateInvoiceTotal = (subtotal: number, taxRate: number): number => {
  const taxAmount = calculateTaxAmount(subtotal, taxRate);
  return subtotal + taxAmount;
};

/**
 * Get complete invoice totals
 */
export const getInvoiceTotals = (items: InvoiceItem[], taxRate: number = 16) => {
  const subtotal = calculateInvoiceSubtotal(items);
  const taxAmount = calculateTaxAmount(subtotal, taxRate);
  const total = subtotal + taxAmount;

  return {
    subtotal,
    taxAmount,
    total,
  };
};

/**
 * Check if invoice is overdue
 */
export const isInvoiceOverdue = (invoice: BusinessInvoice): boolean => {
  if (invoice.status === 'paid' || invoice.status === 'cancelled') {
    return false;
  }
  
  const dueDate = invoice.dueDate instanceof Date ? invoice.dueDate : new Date(invoice.dueDate);
  return new Date() > dueDate;
};

/**
 * Get days until/past due
 */
export const getDaysUntilDue = (dueDate: Date): number => {
  const today = new Date();
  const due = dueDate instanceof Date ? dueDate : new Date(dueDate);
  const diffTime = due.getTime() - today.getTime();
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  return diffDays;
};

/**
 * Get invoice status color
 */
export const getInvoiceStatusColor = (status: BusinessInvoice['status']): {
  bg: string;
  text: string;
  border: string;
} => {
  const colors = {
    draft: { bg: 'bg-slate-100', text: 'text-slate-700', border: 'border-slate-300' },
    sent: { bg: 'bg-blue-100', text: 'text-blue-700', border: 'border-blue-300' },
    paid: { bg: 'bg-green-100', text: 'text-green-700', border: 'border-green-300' },
    overdue: { bg: 'bg-red-100', text: 'text-red-700', border: 'border-red-300' },
    cancelled: { bg: 'bg-slate-100', text: 'text-slate-500', border: 'border-slate-300' },
  };
  
  return colors[status] || colors.draft;
};

/**
 * Get invoice status badge text
 */
export const getInvoiceStatusText = (invoice: BusinessInvoice): string => {
  if (invoice.status === 'paid') return 'Paid';
  if (invoice.status === 'cancelled') return 'Cancelled';
  if (invoice.status === 'draft') return 'Draft';
  
  if (isInvoiceOverdue(invoice)) return 'Overdue';
  
  return 'Sent';
};

/**
 * Format invoice due date text
 */
export const formatDueDateText = (invoice: BusinessInvoice): string => {
  const days = getDaysUntilDue(invoice.dueDate);
  
  if (invoice.status === 'paid') {
    return `Paid on ${new Date(invoice.paidDate!).toLocaleDateString()}`;
  }
  
  if (days < 0) {
    return `${Math.abs(days)} days overdue`;
  }
  
  if (days === 0) {
    return 'Due today';
  }
  
  if (days === 1) {
    return 'Due tomorrow';
  }
  
  if (days <= 7) {
    return `Due in ${days} days`;
  }
  
  return `Due ${new Date(invoice.dueDate).toLocaleDateString()}`;
};

/**
 * Validate invoice data
 */
export const validateInvoice = (invoice: Partial<BusinessInvoice>): {
  valid: boolean;
  errors: string[];
} => {
  const errors: string[] = [];

  if (!invoice.customerName || invoice.customerName.trim() === '') {
    errors.push('Customer name is required');
  }

  if (!invoice.items || invoice.items.length === 0) {
    errors.push('At least one item is required');
  }

  if (invoice.items) {
    invoice.items.forEach((item, index) => {
      if (!item.description || item.description.trim() === '') {
        errors.push(`Item ${index + 1}: Description is required`);
      }
      if (!item.quantity || item.quantity <= 0) {
        errors.push(`Item ${index + 1}: Quantity must be greater than 0`);
      }
      if (!item.unitPrice || item.unitPrice <= 0) {
        errors.push(`Item ${index + 1}: Unit price must be greater than 0`);
      }
    });
  }

  if (!invoice.dueDate) {
    errors.push('Due date is required');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
};

/**
 * Create empty invoice item
 */
export const createEmptyInvoiceItem = (): InvoiceItem => {
  return {
    id: `item-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    description: '',
    quantity: 1,
    unitPrice: 0,
    total: 0,
  };
};

/**
 * Format currency for invoice
 */
export const formatInvoiceCurrency = (amount: number, currency: string = 'KES'): string => {
  return `${currency} ${amount.toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

/**
 * Calculate payment status percentage
 */
export const getPaymentProgress = (invoice: BusinessInvoice): number => {
  if (invoice.status === 'paid') return 100;
  if (invoice.status === 'cancelled') return 0;
  
  // For future partial payments feature
  return 0;
};

/**
 * Get recommended payment terms
 */
export const getPaymentTermOptions = () => {
  return [
    { label: 'Due on receipt', days: 0 },
    { label: 'Net 7', days: 7 },
    { label: 'Net 15', days: 15 },
    { label: 'Net 30', days: 30 },
    { label: 'Net 45', days: 45 },
    { label: 'Net 60', days: 60 },
    { label: 'Net 90', days: 90 },
  ];
};

/**
 * Calculate due date from terms
 */
export const calculateDueDateFromTerms = (days: number): Date => {
  const dueDate = new Date();
  dueDate.setDate(dueDate.getDate() + days);
  return dueDate;
};

/**
 * Get invoice statistics
 */
export const getInvoiceStats = (invoices: BusinessInvoice[]) => {
  const total = invoices.length;
  const draft = invoices.filter(inv => inv.status === 'draft').length;
  const sent = invoices.filter(inv => inv.status === 'sent' && !isInvoiceOverdue(inv)).length;
  const overdue = invoices.filter(inv => isInvoiceOverdue(inv)).length;
  const paid = invoices.filter(inv => inv.status === 'paid').length;
  
  const totalValue = invoices.reduce((sum, inv) => sum + inv.total, 0);
  const paidValue = invoices.filter(inv => inv.status === 'paid').reduce((sum, inv) => sum + inv.total, 0);
  const outstandingValue = invoices.filter(inv => inv.status !== 'paid' && inv.status !== 'cancelled').reduce((sum, inv) => sum + inv.total, 0);
  const overdueValue = invoices.filter(inv => isInvoiceOverdue(inv)).reduce((sum, inv) => sum + inv.total, 0);

  return {
    total,
    draft,
    sent,
    overdue,
    paid,
    totalValue,
    paidValue,
    outstandingValue,
    overdueValue,
    paymentRate: total > 0 ? (paid / total) * 100 : 0,
  };
};

/**
 * Filter invoices by status
 */
export const filterInvoicesByStatus = (
  invoices: BusinessInvoice[],
  status: 'all' | 'draft' | 'sent' | 'overdue' | 'paid' | 'cancelled'
): BusinessInvoice[] => {
  if (status === 'all') return invoices;
  
  if (status === 'overdue') {
    return invoices.filter(inv => isInvoiceOverdue(inv));
  }
  
  return invoices.filter(inv => inv.status === status);
};

/**
 * Sort invoices
 */
export const sortInvoices = (
  invoices: BusinessInvoice[],
  sortBy: 'date' | 'amount' | 'customer' | 'status' | 'dueDate',
  order: 'asc' | 'desc' = 'desc'
): BusinessInvoice[] => {
  const sorted = [...invoices].sort((a, b) => {
    let comparison = 0;
    
    switch (sortBy) {
      case 'date':
        comparison = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        break;
      case 'amount':
        comparison = a.total - b.total;
        break;
      case 'customer':
        comparison = a.customerName.localeCompare(b.customerName);
        break;
      case 'status':
        comparison = a.status.localeCompare(b.status);
        break;
      case 'dueDate':
        comparison = new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
        break;
    }
    
    return order === 'asc' ? comparison : -comparison;
  });
  
  return sorted;
};

/**
 * Search invoices
 */
export const searchInvoices = (
  invoices: BusinessInvoice[],
  searchTerm: string
): BusinessInvoice[] => {
  const term = searchTerm.toLowerCase().trim();
  
  if (!term) return invoices;
  
  return invoices.filter(inv => 
    inv.invoiceNumber.toLowerCase().includes(term) ||
    inv.customerName.toLowerCase().includes(term) ||
    inv.customerEmail?.toLowerCase().includes(term) ||
    inv.items.some(item => item.description.toLowerCase().includes(term))
  );
};

export default {
  generateInvoiceNumber,
  calculateLineItemTotal,
  calculateInvoiceSubtotal,
  calculateTaxAmount,
  calculateInvoiceTotal,
  getInvoiceTotals,
  isInvoiceOverdue,
  getDaysUntilDue,
  getInvoiceStatusColor,
  getInvoiceStatusText,
  formatDueDateText,
  validateInvoice,
  createEmptyInvoiceItem,
  formatInvoiceCurrency,
  getPaymentProgress,
  getPaymentTermOptions,
  calculateDueDateFromTerms,
  getInvoiceStats,
  filterInvoicesByStatus,
  sortInvoices,
  searchInvoices,
};
