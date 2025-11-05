/**
 * Paybill Deposit Handler
 * Routes incoming paybill deposits to correct user accounts via VAN
 */

import { addTransaction, updateUserDocument, getUserDocument } from './firestoreHelpers';
import { validateVAN } from './virtualAccount';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '../config/firebase';
import toast from 'react-hot-toast';

export interface PaybillDeposit {
  transactionId: string;
  amount: number;
  accountNumber: string; // VAN entered by customer
  phoneNumber: string;
  transactionDate: Date;
  paymentMethod: 'mpesa' | 'bank' | 'card';
  reference?: string;
  metadata?: Record<string, any>;
}

export interface DepositResult {
  success: boolean;
  userId?: string;
  transactionId?: string;
  error?: string;
  errorCode?: string;
}

/**
 * Process incoming paybill deposit
 * This is the main entry point for webhook handlers
 */
export const processPaybillDeposit = async (
  deposit: PaybillDeposit
): Promise<DepositResult> => {
  try {
    console.log('📥 Processing paybill deposit:', deposit);

    // 1. Validate VAN format
    if (!validateVAN(deposit.accountNumber)) {
      console.error('❌ Invalid VAN format:', deposit.accountNumber);
      return {
        success: false,
        error: 'Invalid account number format',
        errorCode: 'INVALID_VAN'
      };
    }

    // 2. Find user by VAN
    const user = await getUserByVAN(deposit.accountNumber);
    if (!user) {
      console.error('❌ User not found for VAN:', deposit.accountNumber);
      return {
        success: false,
        error: 'Account not found',
        errorCode: 'USER_NOT_FOUND'
      };
    }

    // 3. Check for duplicate transaction
    const isDuplicate = await checkDuplicateDeposit(deposit.transactionId, user.uid);
    if (isDuplicate) {
      console.warn('⚠️ Duplicate deposit detected:', deposit.transactionId);
      return {
        success: false,
        error: 'Duplicate transaction',
        errorCode: 'DUPLICATE_TRANSACTION'
      };
    }

    // 4. Create deposit transaction
    const txId = await addTransaction({
      uid: user.uid,
      type: 'deposit',
      amount: deposit.amount,
      description: `${deposit.paymentMethod.toUpperCase()} deposit via paybill`,
      status: 'completed',
      direction: '+',
      method: deposit.paymentMethod,
      metadata: {
        paybillTransactionId: deposit.transactionId,
        phoneNumber: deposit.phoneNumber,
        van: deposit.accountNumber,
        reference: deposit.reference,
        ...deposit.metadata
      }
    });

    // 5. Update user balance
    const currentBalance = user.walletBalance || 0;
    const newBalance = currentBalance + deposit.amount;
    await updateUserDocument(user.uid, {
      walletBalance: newBalance
    });

    // 6. Send notification
    await sendDepositNotification(user, deposit.amount, deposit.paymentMethod);

    console.log(`✅ Deposit processed: KES ${deposit.amount} to ${user.displayName}`);

    return {
      success: true,
      userId: user.uid,
      transactionId: txId
    };

  } catch (error: any) {
    console.error('❌ Deposit processing failed:', error);
    return {
      success: false,
      error: error.message || 'Processing failed',
      errorCode: 'PROCESSING_ERROR'
    };
  }
};

/**
 * Find user by Virtual Account Number
 */
export const getUserByVAN = async (van: string): Promise<any | null> => {
  try {
    const q = query(
      collection(db, 'users'),
      where('virtualAccountNumber', '==', van)
    );

    const querySnapshot = await getDocs(q);

    if (querySnapshot.empty) {
      return null;
    }

    const userDoc = querySnapshot.docs[0];
    return {
      uid: userDoc.id,
      ...userDoc.data()
    };
  } catch (error) {
    console.error('Error finding user by VAN:', error);
    return null;
  }
};

/**
 * Check if deposit is duplicate
 */
const checkDuplicateDeposit = async (
  transactionId: string,
  userId: string
): Promise<boolean> => {
  try {
    const q = query(
      collection(db, 'transactions'),
      where('uid', '==', userId),
      where('metadata.paybillTransactionId', '==', transactionId)
    );

    const querySnapshot = await getDocs(q);
    return !querySnapshot.empty;
  } catch (error) {
    console.error('Error checking duplicate:', error);
    return false;
  }
};

/**
 * Send deposit notification to user
 */
const sendDepositNotification = async (
  user: any,
  amount: number,
  method: string
): Promise<void> => {
  try {
    // In production, this would send email/SMS/push notification
    console.log(`📧 Notification sent to ${user.email}: Deposit of KES ${amount} via ${method}`);
    
    // For now, show toast if user is online
    toast.success(`Deposit received: KES ${amount.toLocaleString()}`);
  } catch (error) {
    console.error('Failed to send notification:', error);
  }
};

/**
 * Get deposit history for user
 */
export const getUserDeposits = async (userId: string): Promise<any[]> => {
  try {
    const q = query(
      collection(db, 'transactions'),
      where('uid', '==', userId),
      where('type', '==', 'deposit')
    );

    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));
  } catch (error) {
    console.error('Error getting deposits:', error);
    return [];
  }
};

/**
 * Process failed deposit (for reconciliation)
 */
export const processFailedDeposit = async (
  deposit: PaybillDeposit,
  reason: string
): Promise<void> => {
  try {
    // Log failed deposit for manual review
    await addTransaction({
      uid: 'admin_phantompay',
      type: 'receive',
      amount: deposit.amount,
      description: `Failed deposit - ${reason}`,
      status: 'failed',
      direction: '+',
      method: deposit.paymentMethod,
      metadata: {
        failureReason: reason,
        originalDeposit: deposit
      }
    });

    console.error('❌ Failed deposit logged:', deposit.transactionId);
  } catch (error) {
    console.error('Error logging failed deposit:', error);
  }
};

/**
 * Bulk process deposits (for manual reconciliation)
 */
export const bulkProcessDeposits = async (
  deposits: PaybillDeposit[]
): Promise<{
  successful: number;
  failed: number;
  results: DepositResult[];
}> => {
  const results: DepositResult[] = [];
  let successful = 0;
  let failed = 0;

  for (const deposit of deposits) {
    const result = await processPaybillDeposit(deposit);
    results.push(result);

    if (result.success) {
      successful++;
    } else {
      failed++;
      await processFailedDeposit(deposit, result.error || 'Unknown error');
    }
  }

  return { successful, failed, results };
};

/**
 * Get deposit statistics
 */
export const getDepositStats = async (userId: string): Promise<{
  totalDeposits: number;
  totalAmount: number;
  lastDeposit?: Date;
  depositCount: number;
}> => {
  try {
    const deposits = await getUserDeposits(userId);

    const totalAmount = deposits.reduce((sum, dep) => sum + (dep.amount || 0), 0);
    const depositCount = deposits.length;
    const lastDeposit = deposits.length > 0 
      ? new Date(deposits[0].timestamp) 
      : undefined;

    return {
      totalDeposits: totalAmount,
      totalAmount,
      lastDeposit,
      depositCount
    };
  } catch (error) {
    console.error('Error getting deposit stats:', error);
    return {
      totalDeposits: 0,
      totalAmount: 0,
      depositCount: 0
    };
  }
};
