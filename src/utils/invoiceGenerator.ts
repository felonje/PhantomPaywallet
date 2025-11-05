/**
 * Invoice Generator
 * Create, manage, and send invoices for businesses
 */

import { addDoc, collection, doc, updateDoc, getDoc, query, where, getDocs } from 'firebase/firestore';
import { db } from '../config/firebase';
import { BusinessInvoice, InvoiceItem } from '../types/business';
import { generateBusinessId } from './businessUtils';

/**
 * Generate unique invoice number
 */
export const generateInvoiceNumber = (businessId: string): string => {
  const timestamp = Date.now().toString().slice(-6);
  const random = Math.floor(100 + Math.random() * 900);
  return `INV-${businessId}-${timestamp}${random}`;
};

/**
 * Calculate invoice totals
 */
export const calculateInvoiceTotals = (
  items: InvoiceItem[],
  taxRate: number = 0
): {
  subtotal: number;
  taxAmount: number;
  total: number;
} => {
  const subtotal = items.reduce((sum, item) => sum + item.total, 0);
  const taxAmount = subtotal * (taxRate / 100);
  const total = subtotal + taxAmount;

  return { subtotal, taxAmount, total };
};

/**
 * Create invoice
 */
export const createInvoice = async (
  businessId: string,
  invoiceData: Omit<BusinessInvoice, 'id' | 'invoiceNumber' | 'createdAt' | 'updatedAt' | 'subtotal' | 'taxAmount' | 'total'>
): Promise<BusinessInvoice> => {
  try {
    const invoiceNumber = generateInvoiceNumber(businessId);
    const totals = calculateInvoiceTotals(invoiceData.items, invoiceData.taxRate);

    const invoice: Omit<BusinessInvoice, 'id'> = {
      ...invoiceData,
      businessId,
      invoiceNumber,
      ...totals,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const docRef = await addDoc(collection(db, 'invoices'), invoice);

    console.log(`✅ Invoice created: ${invoiceNumber}`);

    return {
      id: docRef.id,
      ...invoice
    };
  } catch (error) {
    console.error('Failed to create invoice:', error);
    throw error;
  }
};

/**
 * Update invoice
 */
export const updateInvoice = async (
  invoiceId: string,
  updates: Partial<BusinessInvoice>
): Promise<void> => {
  try {
    const invoiceRef = doc(db, 'invoices', invoiceId);
    
    // Recalculate totals if items or tax rate changed
    if (updates.items || updates.taxRate) {
      const invoiceSnap = await getDoc(invoiceRef);
      if (invoiceSnap.exists()) {
        const currentInvoice = invoiceSnap.data() as BusinessInvoice;
        const items = updates.items || currentInvoice.items;
        const taxRate = updates.taxRate !== undefined ? updates.taxRate : currentInvoice.taxRate;
        const totals = calculateInvoiceTotals(items, taxRate);
        
        updates = {
          ...updates,
          ...totals
        };
      }
    }

    await updateDoc(invoiceRef, {
      ...updates,
      updatedAt: new Date()
    });

    console.log(`✅ Invoice ${invoiceId} updated`);
  } catch (error) {
    console.error('Failed to update invoice:', error);
    throw error;
  }
};

/**
 * Mark invoice as paid
 */
export const markInvoiceAsPaid = async (
  invoiceId: string,
  paymentMethod: string
): Promise<void> => {
  try {
    await updateInvoice(invoiceId, {
      status: 'paid',
      paidDate: new Date(),
      paymentMethod
    });

    console.log(`✅ Invoice ${invoiceId} marked as paid`);
  } catch (error) {
    console.error('Failed to mark invoice as paid:', error);
    throw error;
  }
};

/**
 * Cancel invoice
 */
export const cancelInvoice = async (invoiceId: string): Promise<void> => {
  try {
    await updateInvoice(invoiceId, {
      status: 'cancelled'
    });

    console.log(`✅ Invoice ${invoiceId} cancelled`);
  } catch (error) {
    console.error('Failed to cancel invoice:', error);
    throw error;
  }
};

/**
 * Get business invoices
 */
export const getBusinessInvoices = async (businessId: string): Promise<BusinessInvoice[]> => {
  try {
    const q = query(
      collection(db, 'invoices'),
      where('businessId', '==', businessId)
    );

    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    })) as BusinessInvoice[];
  } catch (error) {
    console.error('Failed to get business invoices:', error);
    return [];
  }
};

/**
 * Get overdue invoices
 */
export const getOverdueInvoices = async (businessId: string): Promise<BusinessInvoice[]> => {
  try {
    const invoices = await getBusinessInvoices(businessId);
    const now = new Date();

    return invoices.filter(inv => {
      return inv.status === 'sent' && new Date(inv.dueDate) < now;
    }).map(inv => ({
      ...inv,
      status: 'overdue' as const
    }));
  } catch (error) {
    console.error('Failed to get overdue invoices:', error);
    return [];
  }
};

/**
 * Generate invoice PDF (returns HTML for PDF generation)
 */
export const generateInvoiceHTML = (invoice: BusinessInvoice, businessInfo: {
  name: string;
  email: string;
  phone?: string;
  address?: string;
  logo?: string;
}): string => {
  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-KE', {
      style: 'currency',
      currency: invoice.currency || 'KES',
      minimumFractionDigits: 2
    }).format(amount);
  };

  const formatDate = (date: Date) => {
    return new Date(date).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  };

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <title>Invoice ${invoice.invoiceNumber}</title>
      <style>
        body {
          font-family: 'Arial', sans-serif;
          max-width: 800px;
          margin: 0 auto;
          padding: 40px;
          color: #333;
        }
        .header {
          display: flex;
          justify-content: space-between;
          margin-bottom: 40px;
          border-bottom: 3px solid #4CAF50;
          padding-bottom: 20px;
        }
        .logo {
          max-width: 150px;
        }
        .invoice-title {
          font-size: 32px;
          font-weight: bold;
          color: #4CAF50;
        }
        .business-info, .customer-info {
          margin-bottom: 30px;
        }
        .info-label {
          font-weight: bold;
          color: #666;
          font-size: 12px;
          text-transform: uppercase;
          margin-bottom: 5px;
        }
        .invoice-details {
          background: #f9f9f9;
          padding: 20px;
          border-radius: 8px;
          margin-bottom: 30px;
        }
        table {
          width: 100%;
          border-collapse: collapse;
          margin: 30px 0;
        }
        th {
          background: #4CAF50;
          color: white;
          padding: 12px;
          text-align: left;
          font-weight: 600;
        }
        td {
          padding: 12px;
          border-bottom: 1px solid #eee;
        }
        .text-right {
          text-align: right;
        }
        .totals {
          margin-left: auto;
          width: 300px;
          margin-top: 20px;
        }
        .totals-row {
          display: flex;
          justify-content: space-between;
          padding: 8px 0;
        }
        .total-row {
          font-size: 18px;
          font-weight: bold;
          border-top: 2px solid #333;
          padding-top: 12px;
          margin-top: 12px;
        }
        .notes {
          margin-top: 40px;
          padding: 20px;
          background: #f9f9f9;
          border-left: 4px solid #4CAF50;
        }
        .footer {
          margin-top: 60px;
          text-align: center;
          color: #999;
          font-size: 12px;
          border-top: 1px solid #eee;
          padding-top: 20px;
        }
        .status-badge {
          display: inline-block;
          padding: 6px 12px;
          border-radius: 4px;
          font-size: 12px;
          font-weight: bold;
          text-transform: uppercase;
        }
        .status-paid { background: #4CAF50; color: white; }
        .status-sent { background: #2196F3; color: white; }
        .status-overdue { background: #f44336; color: white; }
        .status-draft { background: #9E9E9E; color: white; }
      </style>
    </head>
    <body>
      <div class="header">
        <div>
          ${businessInfo.logo ? `<img src="${businessInfo.logo}" alt="Logo" class="logo" />` : ''}
          <h2>${businessInfo.name}</h2>
          <div>${businessInfo.email}</div>
          ${businessInfo.phone ? `<div>${businessInfo.phone}</div>` : ''}
          ${businessInfo.address ? `<div>${businessInfo.address}</div>` : ''}
        </div>
        <div class="text-right">
          <div class="invoice-title">INVOICE</div>
          <div class="status-badge status-${invoice.status}">${invoice.status}</div>
        </div>
      </div>

      <div class="invoice-details">
        <div style="display: flex; justify-content: space-between;">
          <div>
            <div class="info-label">Invoice Number</div>
            <div style="font-size: 16px; font-weight: bold;">${invoice.invoiceNumber}</div>
          </div>
          <div>
            <div class="info-label">Invoice Date</div>
            <div>${formatDate(invoice.createdAt)}</div>
          </div>
          <div>
            <div class="info-label">Due Date</div>
            <div style="color: #f44336; font-weight: bold;">${formatDate(invoice.dueDate)}</div>
          </div>
        </div>
      </div>

      <div class="customer-info">
        <div class="info-label">Bill To</div>
        <div style="font-size: 16px; font-weight: bold;">${invoice.customer.name}</div>
        <div>${invoice.customer.email}</div>
        ${invoice.customer.phone ? `<div>${invoice.customer.phone}</div>` : ''}
        ${invoice.customer.address ? `<div>${invoice.customer.address}</div>` : ''}
      </div>

      <table>
        <thead>
          <tr>
            <th>Description</th>
            <th class="text-right">Quantity</th>
            <th class="text-right">Unit Price</th>
            <th class="text-right">Total</th>
          </tr>
        </thead>
        <tbody>
          ${invoice.items.map(item => `
            <tr>
              <td>${item.description}</td>
              <td class="text-right">${item.quantity}</td>
              <td class="text-right">${formatCurrency(item.unitPrice)}</td>
              <td class="text-right">${formatCurrency(item.total)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>

      <div class="totals">
        <div class="totals-row">
          <span>Subtotal:</span>
          <span>${formatCurrency(invoice.subtotal)}</span>
        </div>
        ${invoice.taxRate > 0 ? `
          <div class="totals-row">
            <span>Tax (${invoice.taxRate}%):</span>
            <span>${formatCurrency(invoice.taxAmount)}</span>
          </div>
        ` : ''}
        <div class="totals-row total-row">
          <span>Total:</span>
          <span>${formatCurrency(invoice.total)}</span>
        </div>
      </div>

      ${invoice.notes ? `
        <div class="notes">
          <div class="info-label">Notes</div>
          <div>${invoice.notes}</div>
        </div>
      ` : ''}

      ${invoice.terms ? `
        <div class="notes">
          <div class="info-label">Terms & Conditions</div>
          <div>${invoice.terms}</div>
        </div>
      ` : ''}

      <div class="footer">
        <div>Thank you for your business!</div>
        <div>Powered by PhantomPay</div>
      </div>
    </body>
    </html>
  `;
};
