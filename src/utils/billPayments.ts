/**
 * Bill Payment System
 * Pay utilities, airtime, data, and other bills
 */

import { collection, query, where, getDocs, orderBy, doc, addDoc, Timestamp } from 'firebase/firestore';
import { db } from '../config/firebase';
import { Transaction } from '../types/transaction';
import { addTransaction, updateUserDocument } from './firestoreHelpers';
import { autoCollectTransactionFee } from './revenueCollector';
import axios from 'axios';

export type BillType = 
  | 'electricity' // KPLC
  | 'water' // Nairobi Water, other counties
  | 'airtime' // Safaricom, Airtel, Telkom
  | 'data' // Mobile data bundles
  | 'tv' // DSTV, GOtv, Zuku
  | 'internet' // Home internet
  | 'insurance' // Various providers
  | 'school_fees' // School payments
  | 'government' // KRA, NTSA, etc.
  | 'other';

export interface BillProvider {
  id: string;
  name: string;
  type: BillType;
  logo: string;
  minAmount: number;
  maxAmount: number;
  fee: number; // Flat fee
  feePercentage: number; // Percentage fee
  accountLabel: string; // "Meter Number", "Phone Number", etc.
  validateAccount?: boolean;
  processingTime: string; // "Instant", "5 mins", "24 hours"
}

export interface BillPaymentRequest {
  userId: string;
  providerId: string;
  accountNumber: string;
  amount: number;
  metadata?: Record<string, any>;
}

export interface BillPaymentResult {
  success: boolean;
  transactionId?: string;
  referenceNumber?: string;
  error?: string;
  receipt?: BillReceipt;
}

export interface BillReceipt {
  provider: string;
  accountNumber: string;
  amount: number;
  fee: number;
  totalPaid: number;
  referenceNumber: string;
  timestamp: Date;
  status: string;
}

/**
 * Bill providers database
 */
export const BILL_PROVIDERS: BillProvider[] = [
  // Electricity
  {
    id: 'kplc',
    name: 'Kenya Power (KPLC)',
    type: 'electricity',
    logo: '⚡',
    minAmount: 100,
    maxAmount: 100000,
    fee: 0,
    feePercentage: 0.01, // 1%
    accountLabel: 'Meter Number',
    validateAccount: true,
    processingTime: 'Instant'
  },
  
  // Water
  {
    id: 'nairobi_water',
    name: 'Nairobi Water',
    type: 'water',
    logo: '💧',
    minAmount: 50,
    maxAmount: 50000,
    fee: 30,
    feePercentage: 0,
    accountLabel: 'Account Number',
    validateAccount: true,
    processingTime: 'Instant'
  },
  
  // Airtime
  {
    id: 'safaricom_airtime',
    name: 'Safaricom Airtime',
    type: 'airtime',
    logo: '📱',
    minAmount: 5,
    maxAmount: 10000,
    fee: 0,
    feePercentage: 0,
    accountLabel: 'Phone Number',
    validateAccount: false,
    processingTime: 'Instant'
  },
  {
    id: 'airtel_airtime',
    name: 'Airtel Airtime',
    type: 'airtime',
    logo: '📱',
    minAmount: 5,
    maxAmount: 10000,
    fee: 0,
    feePercentage: 0,
    accountLabel: 'Phone Number',
    validateAccount: false,
    processingTime: 'Instant'
  },
  
  // Data Bundles
  {
    id: 'safaricom_data',
    name: 'Safaricom Data',
    type: 'data',
    logo: '🌐',
    minAmount: 10,
    maxAmount: 5000,
    fee: 0,
    feePercentage: 0,
    accountLabel: 'Phone Number',
    validateAccount: false,
    processingTime: 'Instant'
  },
  
  // TV
  {
    id: 'dstv',
    name: 'DSTV',
    type: 'tv',
    logo: '📺',
    minAmount: 400,
    maxAmount: 20000,
    fee: 50,
    feePercentage: 0,
    accountLabel: 'Smartcard Number',
    validateAccount: true,
    processingTime: '5 minutes'
  },
  {
    id: 'gotv',
    name: 'GOtv',
    type: 'tv',
    logo: '📺',
    minAmount: 200,
    maxAmount: 10000,
    fee: 30,
    feePercentage: 0,
    accountLabel: 'IUC Number',
    validateAccount: true,
    processingTime: '5 minutes'
  },
  
  // Internet
  {
    id: 'zuku',
    name: 'Zuku Internet',
    type: 'internet',
    logo: '🌐',
    minAmount: 500,
    maxAmount: 20000,
    fee: 50,
    feePercentage: 0,
    accountLabel: 'Account Number',
    validateAccount: true,
    processingTime: 'Instant'
  }
];

/**
 * Get bill provider by ID
 */
export const getBillProvider = (providerId: string): BillProvider | undefined => {
  return BILL_PROVIDERS.find(p => p.id === providerId);
};

/**
 * Get bill providers by type
 */
export const getBillProvidersByType = (type: BillType): BillProvider[] => {
  return BILL_PROVIDERS.filter(p => p.type === type);
};

/**
 * Calculate bill payment fee
 */
export const calculateBillFee = (provider: BillProvider, amount: number): number => {
  const flatFee = provider.fee;
  const percentageFee = amount * provider.feePercentage;
  return flatFee + percentageFee;
};

/**
 * Validate bill account (mock - would call provider API)
 */
export const validateBillAccount = async (
  providerId: string,
  accountNumber: string
): Promise<{
  valid: boolean;
  accountName?: string;
  balance?: number;
  error?: string;
}> => {
  try {
    const provider = getBillProvider(providerId);
    
    if (!provider) {
      return { valid: false, error: 'Provider not found' };
    }

    const providerEndpoints = {
      'safaricom': process.env.REACT_APP_SAFARICOM_API_URL,
      'airtel': process.env.REACT_APP_AIRTEL_API_URL,
      'telkom': process.env.REACT_APP_TELKOM_API_URL
    };

    const apiUrl = providerEndpoints[providerId as keyof typeof providerEndpoints];
    if (!apiUrl) {
      return { valid: false, error: 'Provider API not configured' };
    }

    // Call provider's validation API
    const response = await axios.post(`${apiUrl}/validate-account`, {
      accountNumber,
      type: provider.type
    });

    if (!response.data || response.data.error) {
      return {
        valid: false,
        error: response.data?.error || 'Validation failed'
      };
    }

    return {
      valid: true,
      accountName: response.data.accountName,
      balance: response.data.balance
    };
  } catch (error: any) {
    return {
      valid: false,
      error: error.message || 'Validation failed'
    };
  }
};

/**
 * Process bill payment
 */
export const processBillPayment = async (
  request: BillPaymentRequest,
  userBalance: number,
  userTier: string = 'basic'
): Promise<BillPaymentResult> => {
  try {
    // 1. Get provider
    const provider = getBillProvider(request.providerId);
    if (!provider) {
      return { success: false, error: 'Provider not found' };
    }

    // 2. Validate amount
    if (request.amount < provider.minAmount || request.amount > provider.maxAmount) {
      return {
        success: false,
        error: `Amount must be between ${provider.minAmount} and ${provider.maxAmount}`
      };
    }

    // 3. Calculate fee
    const fee = calculateBillFee(provider, request.amount);
    const totalAmount = request.amount + fee;

    // 4. Check balance
    if (userBalance < totalAmount) {
      return {
        success: false,
        error: `Insufficient balance. Required: ${totalAmount}, Available: ${userBalance}`
      };
    }

    // 5. Validate account (if required)
    if (provider.validateAccount) {
      const validation = await validateBillAccount(request.providerId, request.accountNumber);
      if (!validation.valid) {
        return {
          success: false,
          error: validation.error || 'Invalid account number'
        };
      }
    }

    // 6. Process payment with provider API
    const referenceNumber = `BILL${Date.now()}${Math.floor(Math.random() * 1000)}`;
    
    // Mock API call - in production, call actual bill payment API
    const paymentSuccess = await processBillWithProvider(
      provider,
      request.accountNumber,
      request.amount,
      referenceNumber
    );

    if (!paymentSuccess) {
      return { success: false, error: 'Bill payment failed at provider' };
    }

    // 7. Create transaction
    const txId = await addTransaction({
      uid: request.userId,
      type: 'send',
      amount: request.amount,
      fee: fee,
      netAmount: request.amount,
      description: `${provider.name} - ${request.accountNumber}`,
      status: 'completed',
      direction: '-',
      method: 'bill_payment',
      metadata: {
        billType: provider.type,
        providerId: request.providerId,
        providerName: provider.name,
        accountNumber: request.accountNumber,
        referenceNumber: referenceNumber,
        ...request.metadata
      }
    });

    // 8. Update user balance
    const newBalance = userBalance - totalAmount;
    await updateUserDocument(request.userId, {
      walletBalance: newBalance
    });

    // 9. Collect fee revenue
    if (fee > 0) {
      await autoCollectTransactionFee(
        fee,
        txId,
        request.userId,
        'bill_payment',
        userTier
      );
    }

    // 10. Generate receipt
    const receipt: BillReceipt = {
      provider: provider.name,
      accountNumber: request.accountNumber,
      amount: request.amount,
      fee: fee,
      totalPaid: totalAmount,
      referenceNumber: referenceNumber,
      timestamp: new Date(),
      status: 'Success'
    };

    console.log(`✅ Bill payment successful: ${provider.name} - ${request.amount}`);

    return {
      success: true,
      transactionId: txId,
      referenceNumber: referenceNumber,
      receipt: receipt
    };

  } catch (error: any) {
    console.error('Bill payment error:', error);
    return {
      success: false,
      error: error.message || 'Payment failed'
    };
  }
};

/**
 * Process payment with bill provider (mock - integrate with actual APIs)
 */
const processBillWithProvider = async (
  provider: BillProvider,
  accountNumber: string,
  amount: number,
  reference: string
): Promise<boolean> => {
  try {
    console.log(`Processing ${provider.name} payment: ${amount} to ${accountNumber}`);
    
    const providerEndpoints = {
      'safaricom': process.env.REACT_APP_SAFARICOM_API_URL,
      'airtel': process.env.REACT_APP_AIRTEL_API_URL,
      'telkom': process.env.REACT_APP_TELKOM_API_URL
    };

    const apiUrl = providerEndpoints[provider.id as keyof typeof providerEndpoints];
    if (!apiUrl) {
      throw new Error('Provider API not configured');
    }

    // Call provider's payment API
    const response = await axios.post(`${apiUrl}/bill-payment`, {
      accountNumber,
      amount,
      reference,
      type: provider.type,
      timestamp: new Date().toISOString()
    });

    if (!response.data || response.data.error) {
      throw new Error(response.data?.error || 'Payment failed');
    }

    return true;
  } catch (error) {
    console.error('Provider API error:', error);
    return false;
  }
};

/**
 * Get user bill payment history
 */
export const getUserBillPayments = async (userId: string): Promise<Transaction[]> => {
  const transactionsRef = collection(db, 'transactions');
  const q = query(
    transactionsRef,
    where('sender', '==', userId),
    where('method', '==', 'bill_payment'),
    orderBy('timestamp', 'desc')
  );

  const querySnapshot = await getDocs(q);
  return querySnapshot.docs.map(doc => ({
    id: doc.id,
    ...doc.data()
  })) as Transaction[];
};

/**
 * Get popular bills
 */
export const getPopularBills = (): BillProvider[] => {
  return BILL_PROVIDERS.slice(0, 6);
};

/**
 * Get bill payment stats
 */
export const getBillPaymentStats = async (userId: string): Promise<{
  totalSpent: number;
  paymentCount: number;
  favoriteProvider?: string;
  lastPayment?: Date;
}> => {
  const payments = await getUserBillPayments(userId);
  
  const totalSpent = payments.reduce((sum, p) => sum + p.amount, 0);
  const paymentCount = payments.length;
  
  // Find favorite provider
  const providerCounts = payments.reduce((counts: Record<string, number>, p) => {
    const providerId = p.metadata?.providerId;
    if (!providerId) return counts;
    counts[providerId] = (counts[providerId] || 0) + 1;
    return counts;
  }, {});
  
  const favoriteProvider = Object.entries(providerCounts)
    .sort(([, a], [, b]) => b - a)[0]?.[0];
  
  const lastPayment = payments[0]?.timestamp ? new Date(payments[0].timestamp.seconds * 1000) : undefined;

  return {
    totalSpent,
    paymentCount,
    favoriteProvider,
    lastPayment
  };
};

/**
 * Save favorite bill
 */
export const saveFavoriteBill = async (
  userId: string,
  providerId: string,
  accountNumber: string,
  nickname: string
): Promise<void> => {
  try {
    const userRef = doc(db, 'users', userId);
    const favoriteBillRef = collection(userRef, 'favoriteBills');
    
    await addDoc(favoriteBillRef, {
      providerId,
      accountNumber,
      nickname,
      createdAt: Timestamp.now()
    });

    console.log(`Saved favorite bill: ${nickname}`);
  } catch (error) {
    console.error('Error saving favorite bill:', error);
    throw new Error('Failed to save favorite bill');
  }
};

/**
 * Get data bundles (for mobile data)
 */
export const getDataBundles = (network: 'safaricom' | 'airtel' | 'telkom'): Array<{
  id: string;
  name: string;
  data: string;
  validity: string;
  price: number;
}> => {
  const bundles = {
    safaricom: [
      { id: 'saf_daily_20mb', name: 'Daily 20MB', data: '20MB', validity: '24 hours', price: 5 },
      { id: 'saf_daily_50mb', name: 'Daily 50MB', data: '50MB', validity: '24 hours', price: 10 },
      { id: 'saf_weekly_350mb', name: 'Weekly 350MB', data: '350MB', validity: '7 days', price: 50 },
      { id: 'saf_weekly_1gb', name: 'Weekly 1GB', data: '1GB', validity: '7 days', price: 100 },
      { id: 'saf_monthly_3gb', name: 'Monthly 3GB', data: '3GB', validity: '30 days', price: 300 },
      { id: 'saf_monthly_10gb', name: 'Monthly 10GB', data: '10GB', validity: '30 days', price: 999 }
    ],
    airtel: [
      { id: 'air_daily_40mb', name: 'Daily 40MB', data: '40MB', validity: '24 hours', price: 10 },
      { id: 'air_weekly_500mb', name: 'Weekly 500MB', data: '500MB', validity: '7 days', price: 50 },
      { id: 'air_monthly_2gb', name: 'Monthly 2GB', data: '2GB', validity: '30 days', price: 250 }
    ],
    telkom: [
      { id: 'tel_daily_100mb', name: 'Daily 100MB', data: '100MB', validity: '24 hours', price: 10 },
      { id: 'tel_weekly_1gb', name: 'Weekly 1GB', data: '1GB', validity: '7 days', price: 100 }
    ]
  };

  return bundles[network] || [];
};
