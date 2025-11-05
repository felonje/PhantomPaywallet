/**
 * Payment Link Utilities for PhantomPay Business Accounts
 */

import { PaymentLink } from '../types/business';

/**
 * Generate short link ID (8 characters)
 */
export const generatePaymentLinkId = (): string => {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  for (let i = 0; i < 8; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
};

/**
 * Generate full payment link URL
 */
export const generatePaymentLinkUrl = (linkId: string, baseUrl: string = 'https://pay.phantompay.app'): string => {
  return `${baseUrl}/pay/${linkId}`;
};

/**
 * Validate payment amount against link constraints
 */
export const validatePaymentLinkAmount = (
  link: PaymentLink,
  amount: number
): { valid: boolean; error?: string } => {
  if (!link.allowCustomAmount && link.amount && amount !== link.amount) {
    return { valid: false, error: 'Amount does not match payment link' };
  }
  
  if (link.minAmount && amount < link.minAmount) {
    return { valid: false, error: `Minimum amount is KES ${link.minAmount}` };
  }
  
  if (link.maxAmount && amount > link.maxAmount) {
    return { valid: false, error: `Maximum amount is KES ${link.maxAmount}` };
  }
  
  return { valid: true };
};

/**
 * Check if link is expired
 */
export const isLinkExpired = (link: PaymentLink): boolean => {
  if (!link.expiresAt) return false;
  return new Date() > new Date(link.expiresAt);
};

/**
 * Get link status color
 */
export const getLinkStatusColor = (link: PaymentLink): {
  bg: string;
  text: string;
  border: string;
} => {
  if (link.status === 'expired' || isLinkExpired(link)) {
    return { bg: 'bg-slate-100', text: 'text-slate-600', border: 'border-slate-300' };
  }
  if (link.status === 'disabled') {
    return { bg: 'bg-red-100', text: 'text-red-700', border: 'border-red-300' };
  }
  return { bg: 'bg-green-100', text: 'text-green-700', border: 'border-green-300' };
};

/**
 * Format link statistics
 */
export const getLinkStats = (links: PaymentLink[]) => {
  const active = links.filter(l => l.status === 'active' && !isLinkExpired(l)).length;
  const expired = links.filter(l => isLinkExpired(l)).length;
  const totalCollected = links.reduce((sum, l) => sum + l.totalCollected, 0);
  const totalPayments = links.reduce((sum, l) => sum + l.paymentCount, 0);
  
  return {
    active,
    expired,
    total: links.length,
    totalCollected,
    totalPayments,
    avgPayment: totalPayments > 0 ? totalCollected / totalPayments : 0,
  };
};

export default {
  generatePaymentLinkId,
  generatePaymentLinkUrl,
  validatePaymentLinkAmount,
  isLinkExpired,
  getLinkStatusColor,
  getLinkStats,
};
