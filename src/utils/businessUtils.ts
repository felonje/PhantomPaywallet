/**
 * Business Utilities for PhantomPay V2.0
 * Core utility functions for business account operations
 */

import { 
  BusinessProfile, 
  BusinessTier, 
  BusinessTierConfig,
  BusinessTransaction,
  TeamRole,
  TeamPermissions,
  BusinessInvoice,
  PaymentLink,
  BusinessQRCode
} from '../types/business';

// ==================== BUSINESS ID GENERATION ====================

/**
 * Generate unique Business ID (8 characters: 2 letters + 6 digits)
 * Format: PH123456
 */
export const generateBusinessId = (): string => {
  const prefix = 'PH';
  const randomNum = Math.floor(100000 + Math.random() * 900000);
  return `${prefix}${randomNum}`;
};

/**
 * Generate Virtual Account Number (12 digits)
 * Format: Account number for receiving deposits
 */
export const generateVirtualAccountNumber = (): string => {
  const timestamp = Date.now().toString().slice(-8);
  const random = Math.floor(1000 + Math.random() * 9000);
  return `${timestamp}${random}`;
};

/**
 * Validate Business ID format
 */
export const isValidBusinessId = (businessId: string): boolean => {
  const regex = /^PH\d{6}$/;
  return regex.test(businessId);
};

// ==================== BUSINESS TIER CONFIGURATION ====================

/**
 * Business tier configurations with pricing and features
 */
export const BUSINESS_TIER_CONFIGS: Record<BusinessTier, BusinessTierConfig> = {
  basic: {
    tier: 'basic',
    monthlyFee: 0,
    features: [
      'Accept P2B payments',
      'Business ID & QR codes',
      'Basic analytics dashboard',
      'Up to 5 invoices/month',
      'Email support',
      'Virtual account number',
    ],
    p2bDiscount: 0,
    withdrawalDiscount: 0,
    b2bDiscount: 0,
    freeB2BTransfers: false,
    prioritySupport: false,
    analyticsAPI: false,
    customBranding: false,
    teamMemberLimit: 1,
    invoiceLimit: 5,
  },
  plus: {
    tier: 'plus',
    monthlyFee: 800,
    features: [
      'All Basic features',
      'Lower transaction fees (30% off)',
      'Instant settlement',
      'Priority support',
      'Branded QR pages',
      'Unlimited invoices',
      'Payment links',
      'Up to 5 team members',
      'Bulk payroll (up to 50)',
      'Monthly reports',
    ],
    p2bDiscount: 30,
    withdrawalDiscount: 30,
    b2bDiscount: 30,
    freeB2BTransfers: false,
    prioritySupport: true,
    analyticsAPI: false,
    customBranding: true,
    teamMemberLimit: 5,
    invoiceLimit: null,
  },
  vip: {
    tier: 'vip',
    monthlyFee: 1500,
    features: [
      'All Plus features',
      'Free B2B transfers',
      'Analytics API access',
      'Auto loan pre-approval',
      'PhantomPay merchant listing',
      'Custom integrations',
      'Dedicated account manager',
      'Unlimited team members',
      'Bulk payroll (unlimited)',
      'Advanced analytics & insights',
      'White-label QR codes',
    ],
    p2bDiscount: 50,
    withdrawalDiscount: 50,
    b2bDiscount: 100,
    freeB2BTransfers: true,
    prioritySupport: true,
    analyticsAPI: true,
    customBranding: true,
    teamMemberLimit: 999,
    invoiceLimit: null,
  },
};

/**
 * Get tier configuration
 */
export const getTierConfig = (tier: BusinessTier): BusinessTierConfig => {
  return BUSINESS_TIER_CONFIGS[tier];
};

/**
 * Calculate tier upgrade savings
 */
export const calculateTierSavings = (
  currentTier: BusinessTier,
  newTier: BusinessTier,
  monthlyTransactionVolume: number
): {
  monthlySavings: number;
  annualSavings: number;
  breakEvenPoint: number;
  recommendation: string;
} => {
  const currentConfig = getTierConfig(currentTier);
  const newConfig = getTierConfig(newTier);

  // Estimate average fee savings
  const avgFeeRate = 0.01; // 1% average
  const currentFeeDiscount = currentConfig.p2bDiscount / 100;
  const newFeeDiscount = newConfig.p2bDiscount / 100;

  const currentFees = monthlyTransactionVolume * avgFeeRate * (1 - currentFeeDiscount);
  const newFees = monthlyTransactionVolume * avgFeeRate * (1 - newFeeDiscount);
  
  const monthlySavings = currentFees - newFees - (newConfig.monthlyFee - currentConfig.monthlyFee);
  const annualSavings = monthlySavings * 12;

  const additionalCost = newConfig.monthlyFee - currentConfig.monthlyFee;
  const breakEvenPoint = additionalCost > 0 ? additionalCost / (currentFees - newFees || 1) : 0;

  let recommendation = '';
  if (monthlySavings > 0) {
    recommendation = `Upgrading to ${newTier.toUpperCase()} will save you KES ${monthlySavings.toFixed(2)}/month`;
  } else {
    recommendation = `Stay on ${currentTier.toUpperCase()} for now. Upgrade when your volume reaches KES ${(breakEvenPoint * monthlyTransactionVolume).toFixed(0)}/month`;
  }

  return { monthlySavings, annualSavings, breakEvenPoint, recommendation };
};

// ==================== TEAM PERMISSIONS ====================

/**
 * Default permissions by role
 */
export const DEFAULT_ROLE_PERMISSIONS: Record<TeamRole, TeamPermissions> = {
  owner: {
    canViewBalance: true,
    canMakeTransfers: true,
    canWithdraw: true,
    canManageTeam: true,
    canGenerateInvoices: true,
    canAccessReports: true,
    transferLimit: undefined,
    withdrawalLimit: undefined,
  },
  admin: {
    canViewBalance: true,
    canMakeTransfers: true,
    canWithdraw: true,
    canManageTeam: true,
    canGenerateInvoices: true,
    canAccessReports: true,
    transferLimit: 100000,
    withdrawalLimit: 50000,
  },
  accountant: {
    canViewBalance: true,
    canMakeTransfers: false,
    canWithdraw: false,
    canManageTeam: false,
    canGenerateInvoices: true,
    canAccessReports: true,
  },
  cashier: {
    canViewBalance: true,
    canMakeTransfers: true,
    canWithdraw: false,
    canManageTeam: false,
    canGenerateInvoices: true,
    canAccessReports: false,
    transferLimit: 10000,
  },
  viewer: {
    canViewBalance: true,
    canMakeTransfers: false,
    canWithdraw: false,
    canManageTeam: false,
    canGenerateInvoices: false,
    canAccessReports: true,
  },
};

/**
 * Get default permissions for a role
 */
export const getRolePermissions = (role: TeamRole): TeamPermissions => {
  return { ...DEFAULT_ROLE_PERMISSIONS[role] };
};

/**
 * Check if user has permission to perform action
 */
export const hasPermission = (
  permissions: TeamPermissions,
  action: keyof Omit<TeamPermissions, 'transferLimit' | 'withdrawalLimit'>,
  amount?: number
): boolean => {
  const hasBasicPermission = permissions[action];
  
  if (!hasBasicPermission) return false;
  
  // Check amount limits for transfers and withdrawals
  if (action === 'canMakeTransfers' && amount && permissions.transferLimit) {
    return amount <= permissions.transferLimit;
  }
  
  if (action === 'canWithdraw' && amount && permissions.withdrawalLimit) {
    return amount <= permissions.withdrawalLimit;
  }
  
  return true;
};

// ==================== INVOICE MANAGEMENT ====================

/**
 * Generate invoice number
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
 * Calculate invoice totals
 */
export const calculateInvoiceTotals = (
  subtotal: number,
  taxRate: number = 0
): {
  subtotal: number;
  taxAmount: number;
  total: number;
} => {
  const taxAmount = subtotal * (taxRate / 100);
  const total = subtotal + taxAmount;
  
  return { subtotal, taxAmount, total };
};

/**
 * Check if invoice is overdue
 */
export const isInvoiceOverdue = (invoice: BusinessInvoice): boolean => {
  if (invoice.status === 'paid' || invoice.status === 'cancelled') {
    return false;
  }
  
  return new Date() > new Date(invoice.dueDate);
};

/**
 * Get invoice status color
 */
export const getInvoiceStatusColor = (status: BusinessInvoice['status']): string => {
  const colors = {
    draft: 'gray',
    sent: 'blue',
    paid: 'green',
    overdue: 'red',
    cancelled: 'gray',
  };
  
  return colors[status] || 'gray';
};

// ==================== PAYMENT LINKS ====================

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
  return `${baseUrl}/${linkId}`;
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

// ==================== BUSINESS ANALYTICS ====================

/**
 * Calculate revenue growth percentage
 */
export const calculateGrowth = (current: number, previous: number): number => {
  if (previous === 0) return current > 0 ? 100 : 0;
  return ((current - previous) / previous) * 100;
};

/**
 * Format currency
 */
export const formatBusinessCurrency = (amount: number, currency: string = 'KES'): string => {
  return `${currency} ${amount.toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

/**
 * Calculate average transaction value
 */
export const calculateAverageTransactionValue = (
  totalRevenue: number,
  transactionCount: number
): number => {
  if (transactionCount === 0) return 0;
  return totalRevenue / transactionCount;
};

/**
 * Get business health score (0-100)
 */
export const calculateBusinessHealthScore = (metrics: {
  revenueGrowth: number;
  profitMargin: number;
  customerRetention: number;
  transactionVolume: number;
}): number => {
  const weights = {
    revenueGrowth: 0.3,
    profitMargin: 0.3,
    customerRetention: 0.25,
    transactionVolume: 0.15,
  };

  const normalizedRevenue = Math.min(metrics.revenueGrowth / 50, 1); // Cap at 50%
  const normalizedProfit = Math.min(metrics.profitMargin / 30, 1); // Cap at 30%
  const normalizedRetention = metrics.customerRetention / 100;
  const normalizedVolume = Math.min(metrics.transactionVolume / 1000, 1); // Cap at 1000

  const score = 
    normalizedRevenue * weights.revenueGrowth * 100 +
    normalizedProfit * weights.profitMargin * 100 +
    normalizedRetention * weights.customerRetention * 100 +
    normalizedVolume * weights.transactionVolume * 100;

  return Math.round(Math.min(score, 100));
};

/**
 * Format business transaction description
 */
export const formatBusinessTransactionDescription = (
  transaction: BusinessTransaction
): string => {
  switch (transaction.type) {
    case 'p2b_received':
      return `Payment received from ${transaction.counterpartyName || 'Customer'}`;
    case 'b2b_sent':
      return `Transfer to ${transaction.counterpartyName || 'Business'}`;
    case 'b2b_received':
      return `Transfer from ${transaction.counterpartyName || 'Business'}`;
    case 'payroll_payout':
      return `Payroll payment to ${transaction.counterpartyName || 'Employee'}`;
    case 'invoice_payment':
      return `Invoice payment - ${transaction.reference || transaction.invoiceId}`;
    case 'qr_payment':
      return 'QR code payment received';
    case 'payment_link':
      return 'Payment link collection';
    case 'business_withdrawal':
      return `Withdrawal - ${transaction.metadata?.method || 'Bank'}`;
    case 'expense':
      return `Business expense - ${transaction.description}`;
    case 'tier_subscription':
      return `${transaction.metadata?.tier || ''} tier subscription`;
    case 'merchant_fee':
      return 'Merchant service fee';
    default:
      return transaction.description;
  }
};

/**
 * Validate business registration number (Kenya format)
 */
export const validateBusinessRegistration = (regNumber: string): boolean => {
  // Kenya business registration formats: PVT-XXXXXX or C.XXXXXX or BN-XXXXXX
  const patterns = [
    /^PVT-\d{6}$/,
    /^C\.\d{6}$/,
    /^BN-\d{6,8}$/,
  ];
  
  return patterns.some(pattern => pattern.test(regNumber));
};

/**
 * Validate KRA PIN (Kenya Revenue Authority)
 */
export const validateKRAPin = (pin: string): boolean => {
  // Format: A000000000X (letter + 9 digits + letter)
  const pattern = /^[A-Z]\d{9}[A-Z]$/;
  return pattern.test(pin);
};

export default {
  generateBusinessId,
  generateVirtualAccountNumber,
  isValidBusinessId,
  getTierConfig,
  calculateTierSavings,
  getRolePermissions,
  hasPermission,
  generateInvoiceNumber,
  calculateInvoiceTotals,
  isInvoiceOverdue,
  getInvoiceStatusColor,
  generatePaymentLinkId,
  generatePaymentLinkUrl,
  validatePaymentLinkAmount,
  calculateGrowth,
  formatBusinessCurrency,
  calculateAverageTransactionValue,
  calculateBusinessHealthScore,
  formatBusinessTransactionDescription,
  validateBusinessRegistration,
  validateKRAPin,
};
