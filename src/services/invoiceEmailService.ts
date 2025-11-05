/**
 * Invoice Email Service
 * Handles sending invoice emails to customers
 */

import { BusinessInvoice } from '../types/business';
import { httpsCallable } from 'firebase/functions';
import { functions } from '../config/firebase';

interface SendInvoiceEmailParams {
  invoice: BusinessInvoice;
  businessName: string;
  businessEmail: string;
}

/**
 * Send invoice email to customer
 * This calls a Firebase Cloud Function that handles email sending
 */
export const sendInvoiceEmail = async (params: SendInvoiceEmailParams): Promise<void> => {
  try {
    // In production, this would call a Cloud Function
    const sendEmail = httpsCallable(functions, 'sendInvoiceEmail');
    
    await sendEmail({
      to: params.invoice.customer.email,
      invoiceNumber: params.invoice.invoiceNumber,
      amount: params.invoice.total,
      dueDate: params.invoice.dueDate,
      businessName: params.businessName,
      businessEmail: params.businessEmail,
      invoiceId: params.invoice.id,
    });
  } catch (error) {
    console.error('Error sending invoice email:', error);
    // For now, just log - email sending requires Firebase Cloud Functions setup
    throw new Error('Email service not configured. Please set up Firebase Cloud Functions.');
  }
};

/**
 * Send invoice reminder email
 */
export const sendInvoiceReminder = async (params: SendInvoiceEmailParams): Promise<void> => {
  try {
    const sendReminder = httpsCallable(functions, 'sendInvoiceReminder');
    
    await sendReminder({
      to: params.invoice.customer.email,
      invoiceNumber: params.invoice.invoiceNumber,
      amount: params.invoice.total,
      dueDate: params.invoice.dueDate,
      businessName: params.businessName,
      invoiceId: params.invoice.id,
    });
  } catch (error) {
    console.error('Error sending invoice reminder:', error);
    throw new Error('Email service not configured. Please set up Firebase Cloud Functions.');
  }
};

/**
 * Fallback: Create email link (opens user's email client)
 */
export const createInvoiceEmailLink = (invoice: BusinessInvoice, businessName: string): string => {
  const subject = `Invoice ${invoice.invoiceNumber} from ${businessName}`;
  const body = `
Dear ${invoice.customer.name},

Please find attached your invoice ${invoice.invoiceNumber}.

Invoice Details:
- Invoice Number: ${invoice.invoiceNumber}
- Amount: KES ${invoice.total.toLocaleString()}
- Due Date: ${new Date(invoice.dueDate).toLocaleDateString()}

Payment Terms: ${invoice.paymentTerms}

Thank you for your business!

Best regards,
${businessName}
  `.trim();

  return `mailto:${invoice.customer.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
};

export default {
  sendInvoiceEmail,
  sendInvoiceReminder,
  createInvoiceEmailLink,
};
