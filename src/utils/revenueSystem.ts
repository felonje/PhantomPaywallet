/**
 * PhantomPay Revenue Collection System
 * Enhanced revenue tracking and collection for all business operations
 */

import { addTransaction, updateUserDocument } from './firestoreHelpers';
import { doc, getDoc, updateDoc, increment, serverTimestamp } from 'firebase/firestore';
import { db } from '../config/firebase';

// Admin wallet ID (PhantomPay revenue account)
const ADMIN_WALLET_UID = 'admin_phantompay';

export interface RevenueRecord {
  amount: number;
  type: 'transaction_fee' | 'subscription_fee' | 'merchant_fee' | 'loan_interest' | 'withdrawal_penalty' | 'other';
  sourceUserId: string;
  sourceType: 'personal' | 'business';
  description: string;
  metadata?: Record<string, any>;
}

/**
 * Collect revenue to PhantomPay admin wallet
 */
export const collectRevenue = async (record: RevenueRecord): Promise<void> => {
  try {
    // 1. Create revenue transaction record
    await addTransaction({
      uid: ADMIN_WALLET_UID,
      type: 'receive',
      amount: record.amount,
      description: `Revenue: ${record.description}`,
      status: 'completed',
      sender: record.sourceUserId,
      direction: '+',
      method: 'revenue_collection',
      metadata: {
        revenueType: record.type,
        sourceType: record.sourceType,
        ...record.metadata
      }
    });

    // 2. Update admin wallet balance
    const adminWalletRef = doc(db, 'admin_wallet', 'main');
    await updateDoc(adminWalletRef, {
      totalRevenue: increment(record.amount),
      [`revenueByType.${record.type}`]: increment(record.amount),
      lastUpdated: serverTimestamp()
    });

    console.log(`✅ Revenue collected: KES ${record.amount.toFixed(2)} (${record.type})`);
  } catch (error) {
    console.error('Failed to collect revenue:', error);
    throw error;
  }
};

/**
 * Collect P2B transaction fees
 */
export const collectP2BFee = async (
  fee: number,
  transactionId: string,
  senderUid: string,
  senderTier: string
): Promise<void> => {
  await collectRevenue({
    amount: fee,
    type: 'transaction_fee',
    sourceUserId: senderUid,
    sourceType: 'personal',
    description: `P2B transaction fee (${senderTier} tier)`,
    metadata: {
      transactionId,
      tier: senderTier,
      feeType: 'p2b'
    }
  });
};

/**
 * Collect B2P transaction fees
 */
export const collectB2PFee = async (
  fee: number,
  transactionId: string,
  businessUid: string,
  businessTier: string
): Promise<void> => {
  await collectRevenue({
    amount: fee,
    type: 'merchant_fee',
    sourceUserId: businessUid,
    sourceType: 'business',
    description: `B2P transfer fee (${businessTier} tier)`,
    metadata: {
      transactionId,
      tier: businessTier,
      feeType: 'b2p'
    }
  });
};

/**
 * Collect business subscription fees
 */
export const collectBusinessSubscription = async (
  amount: number,
  businessUid: string,
  tier: string,
  period: 'monthly' | 'yearly'
): Promise<void> => {
  await collectRevenue({
    amount,
    type: 'subscription_fee',
    sourceUserId: businessUid,
    sourceType: 'business',
    description: `Business ${tier} subscription (${period})`,
    metadata: {
      tier,
      period,
      subscriptionType: 'business'
    }
  });
};

/**
 * Collect payroll processing fees
 */
export const collectPayrollFee = async (
  totalPayrollAmount: number,
  employeeCount: number,
  businessUid: string
): Promise<void> => {
  const feeRate = 0.01; // 1% payroll processing fee
  const fee = totalPayrollAmount * feeRate;

  await collectRevenue({
    amount: fee,
    type: 'merchant_fee',
    sourceUserId: businessUid,
    sourceType: 'business',
    description: `Payroll processing fee for ${employeeCount} employees`,
    metadata: {
      totalPayrollAmount,
      employeeCount,
      feeRate: feeRate * 100 + '%'
    }
  });
};

/**
 * Collect QR code payment fees
 */
export const collectQRPaymentFee = async (
  fee: number,
  businessUid: string,
  qrCodeId: string
): Promise<void> => {
  await collectRevenue({
    amount: fee,
    type: 'merchant_fee',
    sourceUserId: businessUid,
    sourceType: 'business',
    description: 'QR code payment processing fee',
    metadata: {
      qrCodeId,
      feeType: 'qr_payment'
    }
  });
};

/**
 * Collect invoice payment fees
 */
export const collectInvoiceFee = async (
  fee: number,
  businessUid: string,
  invoiceId: string,
  invoiceAmount: number
): Promise<void> => {
  await collectRevenue({
    amount: fee,
    type: 'merchant_fee',
    sourceUserId: businessUid,
    sourceType: 'business',
    description: 'Invoice payment processing fee',
    metadata: {
      invoiceId,
      invoiceAmount,
      feeType: 'invoice_payment'
    }
  });
};

/**
 * Get revenue statistics
 */
export interface RevenueStats {
  totalRevenue: number;
  todayRevenue: number;
  weekRevenue: number;
  monthRevenue: number;
  revenueByType: Record<string, number>;
  topRevenueBusinesses: Array<{
    businessId: string;
    businessName: string;
    totalRevenue: number;
  }>;
}

export const getRevenueStats = async (): Promise<RevenueStats> => {
  try {
    const adminWalletRef = doc(db, 'admin_wallet', 'main');
    const adminWalletSnap = await getDoc(adminWalletRef);

    if (!adminWalletSnap.exists()) {
      return {
        totalRevenue: 0,
        todayRevenue: 0,
        weekRevenue: 0,
        monthRevenue: 0,
        revenueByType: {},
        topRevenueBusinesses: []
      };
    }

    const data = adminWalletSnap.data();
    return {
      totalRevenue: data.totalRevenue || 0,
      todayRevenue: data.todayRevenue || 0,
      weekRevenue: data.weekRevenue || 0,
      monthRevenue: data.monthRevenue || 0,
      revenueByType: data.revenueByType || {},
      topRevenueBusinesses: data.topRevenueBusinesses || []
    };
  } catch (error) {
    console.error('Failed to get revenue stats:', error);
    throw error;
  }
};

/**
 * Initialize admin wallet if it doesn't exist
 */
export const initializeAdminWallet = async (): Promise<void> => {
  try {
    const adminWalletRef = doc(db, 'admin_wallet', 'main');
    const adminWalletSnap = await getDoc(adminWalletRef);

    if (!adminWalletSnap.exists()) {
      await updateDoc(adminWalletRef, {
        totalRevenue: 0,
        todayRevenue: 0,
        weekRevenue: 0,
        monthRevenue: 0,
        revenueByType: {
          transaction_fee: 0,
          subscription_fee: 0,
          merchant_fee: 0,
          loan_interest: 0,
          withdrawal_penalty: 0,
          other: 0
        },
        topRevenueBusinesses: [],
        createdAt: serverTimestamp(),
        lastUpdated: serverTimestamp()
      });

      console.log('✅ Admin wallet initialized');
    }
  } catch (error) {
    console.error('Failed to initialize admin wallet:', error);
  }
};
