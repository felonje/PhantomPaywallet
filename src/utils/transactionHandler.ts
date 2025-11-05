/**
 * Centralized Transaction Handler
 * Implements the transaction flow: validate → calculate → create → update → record → notify
 */

import { Transaction } from '../types';
import { getFeeBreakdown } from './feeCalculator';
import { addTransaction, updateUserDocument } from './firestoreHelpers';
import { autoCollectTransactionFee } from './revenueCollector';
import toast from 'react-hot-toast';

export interface TransactionRequest {
  uid: string;
  type: Transaction['type'];
  amount: number;
  description: string;
  recipient?: string;
  sender?: string;
  method?: string;
  metadata?: Record<string, any>;
}

export interface TransactionResult {
  success: boolean;
  transactionId?: string;
  error?: string;
  netAmount?: number;
  fee?: number;
}

/**
 * Validate if user has sufficient funds for transaction
 */
export const validateFunds = (
  userBalance: number,
  amount: number,
  fee: number = 0
): boolean => {
  const totalRequired = amount + fee;
  return userBalance >= totalRequired;
};

/**
 * Create a transaction with full validation and processing
 */
export const createTransactionWithValidation = async (
  request: TransactionRequest,
  userBalance: number,
  premiumTier: string = 'basic'
): Promise<TransactionResult> => {
  try {
    // Determine transaction direction
    const isDebit = ['send', 'withdrawal', 'airtime', 'data', 'savings_deposit', 'loan_repayment'].includes(request.type);
    const direction: '+' | '-' = isDebit ? '-' : '+';

    // Calculate fees for debit transactions
    let fee = 0;
    let netAmount = request.amount;
    
    if (isDebit) {
      const feeType = request.type === 'send' ? 'p2p' : 
                     request.type === 'withdrawal' ? 'withdrawal' : 
                     'other';
      
      if (feeType !== 'other') {
        const feeBreakdown = getFeeBreakdown(request.amount, feeType, premiumTier);
        fee = feeBreakdown.totalFee;
        netAmount = feeBreakdown.netAmount;
      }
    }

    // Validate funds for debit transactions
    if (isDebit && !validateFunds(userBalance, request.amount, fee)) {
      return {
        success: false,
        error: 'Insufficient funds for this transaction'
      };
    }

    // Create transaction record
    const transactionId = await addTransaction({
      uid: request.uid,
      type: request.type,
      amount: request.amount,
      fee: fee > 0 ? fee : undefined,
      netAmount: netAmount,
      description: request.description,
      status: 'completed',
      recipient: request.recipient,
      sender: request.sender,
      method: request.method,
      direction
    });

    // Update user balance
    const balanceChange = direction === '+' ? request.amount : -(request.amount + fee);
    const newBalance = userBalance + balanceChange;
    await updateUserDocument(request.uid, { walletBalance: newBalance });

    // Record revenue if there's a fee
    if (fee > 0 && isDebit) {
      await autoCollectTransactionFee(
        fee,
        transactionId,
        request.uid,
        request.type,
        premiumTier
      );
    }

    // Success notification
    toast.success(`Transaction completed successfully`);

    return {
      success: true,
      transactionId,
      netAmount,
      fee
    };

  } catch (error: any) {
    console.error('Transaction failed:', error);
    return {
      success: false,
      error: error.message || 'Transaction failed'
    };
  }
};

/**
 * Create a pending transaction (for async processing like paybill deposits)
 */
export const createPendingTransaction = async (
  request: TransactionRequest
): Promise<TransactionResult> => {
  try {
    const transactionId = await addTransaction({
      uid: request.uid,
      type: request.type,
      amount: request.amount,
      description: request.description,
      status: 'pending',
      recipient: request.recipient,
      sender: request.sender,
      method: request.method,
      direction: request.type === 'deposit' ? '+' : '-'
    });

    return {
      success: true,
      transactionId
    };

  } catch (error: any) {
    console.error('Failed to create pending transaction:', error);
    return {
      success: false,
      error: error.message || 'Failed to create transaction'
    };
  }
};

/**
 * Update transaction status (for completing pending transactions)
 */
export const updateTransactionStatus = async (
  transactionId: string,
  status: 'completed' | 'failed',
  metadata?: Record<string, any>
): Promise<boolean> => {
  try {
    // Implementation would update Firestore transaction document
    console.log(`Updating transaction ${transactionId} to ${status}`, metadata);
    return true;
  } catch (error) {
    console.error('Failed to update transaction status:', error);
    return false;
  }
};

/**
 * Generate transaction correlation ID for tracking
 */
export const generateCorrelationId = (): string => {
  return `TXN-${Date.now()}-${Math.random().toString(36).substring(2, 9).toUpperCase()}`;
};

/**
 * Enrich transaction with metadata
 */
export const enrichTransactionMetadata = (
  request: TransactionRequest,
  additionalData?: Record<string, any>
): TransactionRequest => {
  return {
    ...request,
    metadata: {
      ...request.metadata,
      ...additionalData,
      correlationId: generateCorrelationId(),
      timestamp: new Date().toISOString(),
      userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'server'
    }
  };
};
