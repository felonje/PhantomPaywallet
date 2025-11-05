/**
 * Business Utilities Index
 * Central export for all business-related utilities
 */

// Business helpers
export {
  createBusinessProfile,
  getUserByBusinessId,
  getBusinessProfile,
  updateBusinessProfile,
  searchBusinesses,
  getVerifiedBusinesses,
  verifyBusiness,
  isBusinessIdAvailable,
  generateUniqueBusinessId
} from '../businessHelpers';

// Business utilities
export {
  generateBusinessId,
  isValidBusinessId,
  getTierConfig,
  calculateTierSavings,
  getRolePermissions,
  hasPermission,
  BUSINESS_TIER_CONFIGS,
  DEFAULT_ROLE_PERMISSIONS
} from '../businessUtils';

// Business transfers
export {
  processP2BTransfer,
  processB2PTransfer,
  processBulkB2PTransfer,
  type P2BTransferRequest,
  type B2PTransferRequest,
  type BulkB2PTransferRequest,
  type TransferResult,
  type BulkTransferResult
} from '../businessTransfers';

// QR code generation
export {
  generateQRCodeData,
  generateQRCodeImage,
  generateQRCodeSVG,
  parseQRCodeData,
  validateQRCodeData,
  generatePrintableQRCode,
  downloadQRCode,
  generateBusinessCardQR,
  type QRCodeOptions,
  type QRCodeData
} from '../qrCodeGenerator';

// Revenue system
export {
  collectRevenue,
  collectP2BFee,
  collectB2PFee,
  collectBusinessSubscription,
  collectPayrollFee,
  collectQRPaymentFee,
  collectInvoiceFee,
  getRevenueStats,
  initializeAdminWallet,
  type RevenueRecord,
  type RevenueStats
} from '../revenueSystem';

// Business tier management
export {
  upgradeBusinessTier,
  downgradeBusinessTier,
  renewBusinessTier,
  isTierExpired,
  getDaysUntilExpiry,
  getTierPricing,
  compareTiers,
  type TierUpgradeRequest,
  type TierUpgradeResult
} from '../businessTierManager';

// Invoice generator
export {
  generateInvoiceNumber,
  calculateInvoiceTotals,
  createInvoice,
  updateInvoice,
  markInvoiceAsPaid,
  cancelInvoice,
  getBusinessInvoices,
  getOverdueInvoices,
  generateInvoiceHTML
} from '../invoiceGenerator';

// Business types
export type {
  AccountType,
  BusinessTier,
  BusinessCategory,
  TeamRole,
  BusinessProfile,
  BusinessAddress,
  KYCDocument,
  BusinessAccount,
  CustomerInsight,
  TeamMember,
  TeamPermissions,
  BusinessInvoice,
  InvoiceItem,
  PaymentLink,
  BusinessQRCode,
  PayrollBatch,
  PayrollPayment,
  B2BTransfer,
  BusinessExpense,
  ExpenseCategory,
  BusinessAnalytics,
  BusinessTierConfig,
  BusinessTransactionType,
  BusinessTransaction,
  BusinessDashboardData,
  ChartDataPoint
} from '../../types/business';
