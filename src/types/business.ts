/**
 * Business Account Types for PhantomPay V2.0
 * Comprehensive type definitions for Business accounts, operations, and analytics
 */

export type AccountType = 'personal' | 'business';

export type BusinessTier = 'basic' | 'plus' | 'vip';

export type BusinessCategory = 
  | 'retail'
  | 'hospitality'
  | 'professional_services'
  | 'technology'
  | 'healthcare'
  | 'education'
  | 'manufacturing'
  | 'agriculture'
  | 'transport'
  | 'real_estate'
  | 'other';

export type TeamRole = 'owner' | 'admin' | 'accountant' | 'cashier' | 'viewer';

export interface BusinessProfile {
  businessId: string; // Unique Business ID for customer payments
  businessName: string;
  businessEmail: string;
  businessPhone: string;
  businessCategory: BusinessCategory;
  registrationNumber?: string;
  taxIdNumber?: string;
  businessAddress?: BusinessAddress;
  businessLogo?: string;
  description?: string;
  website?: string;
  verified: boolean;
  kycStatus: 'pending' | 'verified' | 'rejected';
  kycDocuments?: KYCDocument[];
  createdAt: Date;
  updatedAt: Date;
}

export interface BusinessAddress {
  street: string;
  city: string;
  county: string;
  country: string;
  postalCode?: string;
}

export interface KYCDocument {
  id: string;
  type: 'business_registration' | 'tax_certificate' | 'id_document' | 'proof_of_address';
  documentUrl: string;
  uploadedAt: Date;
  status: 'pending' | 'verified' | 'rejected';
  rejectionReason?: string;
}

export interface BusinessAccount {
  uid: string; // Same as user uid
  accountType: 'business';
  profile: BusinessProfile;
  walletBalance: number;
  tier: BusinessTier;
  tierExpiry?: Date;
  autoRenew: boolean;
  virtualAccountNumber: string; // For receiving deposits
  totalRevenue: number;
  totalExpenses: number;
  totalTransactions: number;
  averageTransactionValue: number;
  topCustomers?: CustomerInsight[];
  createdAt: Date;
  lastActive: Date;
}

export interface CustomerInsight {
  customerId: string;
  customerName: string;
  totalPaid: number;
  transactionCount: number;
  lastTransaction: Date;
}

export interface TeamMember {
  id: string;
  businessId: string;
  uid?: string;
  email: string;
  fullName?: string;
  role: TeamRole;
  permissions: TeamPermissions;
  status: 'active' | 'suspended' | 'invited';
  createdAt?: Date;
  invitedAt: Date;
  joinedAt?: Date;
  lastActive?: Date;
}

export interface TeamPermissions {
  canViewDashboard: boolean;
  canViewBalance: boolean;
  canMakeTransfers: boolean;
  canWithdraw: boolean;
  canManageTeam: boolean;
  canManageSettings: boolean;
  canManageInvoices: boolean;
  canManagePayments: boolean;
  canViewReports: boolean;
  canExportData: boolean;
  canAccessReports: boolean;
  canGenerateInvoices: boolean;
  transferLimit?: number;
  withdrawalLimit?: number;
}

export interface BusinessInvoice {
  id: string;
  businessId: string;
  invoiceNumber: string;
  customer: {
    name: string;
    email: string;
    phone?: string;
    address?: string;
  };
  customerId?: string;
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  items: InvoiceItem[];
  subtotal: number;
  taxRate: number;
  taxAmount: number;
  total: number;
  currency: string;
  status: 'draft' | 'sent' | 'paid' | 'overdue' | 'cancelled';
  dueDate: Date;
  paidDate?: Date;
  paymentMethod?: string;
  paymentTerms: string;
  notes?: string;
  terms?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface InvoiceItem {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

export interface PaymentLink {
  id: string;
  businessId: string;
  linkId: string; // Short unique ID for URL
  title: string;
  description?: string;
  amount?: number; // Optional for flexible amounts
  currency: string;
  allowCustomAmount: boolean;
  minAmount?: number;
  maxAmount?: number;
  status: 'active' | 'expired' | 'disabled';
  expiresAt?: Date;
  successUrl?: string;
  cancelUrl?: string;
  totalCollected: number;
  paymentCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface BusinessQRCode {
  id: string;
  businessId: string;
  qrType: 'static' | 'dynamic';
  amount?: number; // For static QR
  description?: string;
  qrData: string;
  qrCodeUrl?: string; // Base64 or storage URL
  customBranding: boolean;
  brandColor?: string;
  logoUrl?: string;
  scanCount: number;
  totalCollected: number;
  status: 'active' | 'inactive';
  expiresAt?: Date;
  createdAt: Date;
}

export interface PayrollBatch {
  id: string;
  businessId: string;
  batchName: string;
  totalEmployees: number;
  totalAmount: number;
  totalFees: number;
  netAmount: number;
  status: 'draft' | 'processing' | 'completed' | 'failed' | 'partial';
  payments: PayrollPayment[];
  scheduledDate?: Date;
  processedDate?: Date;
  createdBy: string;
  createdAt: Date;
}

export interface PayrollPayment {
  id: string;
  employeeId: string;
  employeeName: string;
  accountNumber: string;
  accountType: 'mobile' | 'bank';
  amount: number;
  fee: number;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  failureReason?: string;
  processedAt?: Date;
}

export interface B2BTransfer {
  id: string;
  fromBusinessId: string;
  toBusinessId: string;
  amount: number;
  fee: number;
  description?: string;
  reference?: string;
  status: 'pending' | 'completed' | 'failed';
  createdAt: Date;
  completedAt?: Date;
}

export interface BusinessExpense {
  id: string;
  businessId: string;
  category: ExpenseCategory;
  description: string;
  amount: number;
  vendor?: string;
  receiptUrl?: string;
  paymentMethod: string;
  transactionId?: string;
  date: Date;
  notes?: string;
  createdBy: string;
  createdAt: Date;
}

export type ExpenseCategory = 
  | 'salaries'
  | 'rent'
  | 'utilities'
  | 'supplies'
  | 'marketing'
  | 'transport'
  | 'equipment'
  | 'taxes'
  | 'insurance'
  | 'professional_fees'
  | 'other';

export interface BusinessAnalytics {
  businessId: string;
  period: 'daily' | 'weekly' | 'monthly' | 'yearly';
  totalRevenue: number;
  totalExpenses: number;
  netProfit: number;
  transactionVolume: number;
  averageOrderValue: number;
  topProducts?: ProductAnalytics[];
  revenueByCategory?: CategoryRevenue[];
  customerGrowth: number;
  returningCustomers: number;
  peakTransactionHours?: number[];
  updatedAt: Date;
}

export interface ProductAnalytics {
  productName: string;
  unitsSold: number;
  revenue: number;
}

export interface CategoryRevenue {
  category: string;
  revenue: number;
  percentage: number;
}

export interface BusinessTaxReport {
  id: string;
  businessId: string;
  reportType: 'monthly' | 'quarterly' | 'annual';
  period: string;
  totalRevenue: number;
  totalExpenses: number;
  taxableIncome: number;
  taxRate: number;
  taxOwed: number;
  deductions: TaxDeduction[];
  generatedAt: Date;
  exportUrl?: string;
}

export interface TaxDeduction {
  category: string;
  amount: number;
  description: string;
}

// Business Tier Pricing & Features
export interface BusinessTierConfig {
  tier: BusinessTier;
  monthlyFee: number;
  features: string[];
  p2bDiscount: number; // Percentage
  withdrawalDiscount: number;
  b2bDiscount: number;
  freeB2BTransfers: boolean;
  prioritySupport: boolean;
  analyticsAPI: boolean;
  customBranding: boolean;
  teamMemberLimit: number;
  invoiceLimit: number | null; // null = unlimited
}

// Business Transaction Types (extends base Transaction)
export type BusinessTransactionType = 
  | 'p2b_received' // Payment from personal account
  | 'b2b_sent' // Business to business transfer
  | 'b2b_received' // Received from business
  | 'payroll_payout' // Salary payment to employee
  | 'invoice_payment' // Invoice payment received
  | 'qr_payment' // QR code payment
  | 'payment_link' // Payment link collection
  | 'business_withdrawal' // Withdrawal to bank/mobile
  | 'expense' // Business expense
  | 'tier_subscription' // Business tier payment
  | 'merchant_fee'; // Merchant service fee

export interface BusinessTransaction {
  id: string;
  businessId: string;
  type: BusinessTransactionType;
  amount: number;
  fee: number;
  netAmount: number;
  description: string;
  timestamp: Date;
  status: 'pending' | 'completed' | 'failed';
  counterpartyId?: string;
  counterpartyName?: string;
  counterpartyType?: 'personal' | 'business';
  invoiceId?: string;
  paymentLinkId?: string;
  reference?: string;
  metadata?: Record<string, any>;
}

// Business Dashboard Widgets
export interface BusinessDashboardData {
  balance: number;
  todayRevenue: number;
  weekRevenue: number;
  monthRevenue: number;
  pendingInvoices: number;
  pendingInvoicesValue: number;
  recentTransactions: BusinessTransaction[];
  topCustomers: CustomerInsight[];
  revenueChart: ChartDataPoint[];
  expensesChart: ChartDataPoint[];
}

export interface ChartDataPoint {
  label: string;
  value: number;
  date?: Date;
}
