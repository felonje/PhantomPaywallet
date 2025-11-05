/**
 * Business Transfer Utilities
 * Handles P2B (Personal to Business) and B2P (Business to Personal) transfers
 */

import { addTransaction, updateUserDocument, getUserDocument } from './firestoreHelpers';
import { getFeeBreakdown } from './feeCalculator';
import { autoCollectTransactionFee, collectRevenueToAdminWallet } from './revenueCollector';
import { getUserByBusinessId, getBusinessProfile } from './businessHelpers';
import toast from 'react-hot-toast';

export interface P2BTransferRequest {
  senderUid: string;
  businessId: string; // Business ID (e.g., PH123456)
  amount: number;
  description?: string;
  metadata?: Record<string, any>;
}

export interface B2PTransferRequest {
  businessUid: string;
  recipientUid?: string;
  recipientVAN?: string; // Virtual Account Number
  recipientPhoneNumber?: string;
  amount: number;
  description: string;
  transferType: 'payroll' | 'refund' | 'payout' | 'other';
  metadata?: Record<string, any>;
}

export interface TransferResult {
  success: boolean;
  transactionId?: string;
  error?: string;
  fee?: number;
  netAmount?: number;
}

/**
 * Process P2B Transfer (Personal User → Business)
 */
export const processP2BTransfer = async (
  request: P2BTransferRequest,
  senderBalance: number,
  senderPremiumTier: string = 'basic'
): Promise<TransferResult> => {
  try {
    // 1. Get business by Business ID
    const business = await getUserByBusinessId(request.businessId);
    if (!business) {
      return {
        success: false,
        error: `Business with ID ${request.businessId} not found`
      };
    }

    // 2. Calculate fees (P2B has lower fees than P2P)
    const feeBreakdown = getFeeBreakdown(request.amount, 'p2b', senderPremiumTier);
    const totalAmount = request.amount + feeBreakdown.totalFee;

    // 3. Validate sender has sufficient funds
    if (senderBalance < totalAmount) {
      return {
        success: false,
        error: `Insufficient balance. Required: KES ${totalAmount.toFixed(2)}, Available: KES ${senderBalance.toFixed(2)}`
      };
    }

    // 4. Create sender transaction (debit)
    const senderTxId = await addTransaction({
      uid: request.senderUid,
      type: 'send',
      amount: request.amount,
      fee: feeBreakdown.totalFee,
      netAmount: request.amount,
      description: request.description || `Payment to ${business.profile?.businessProfile?.businessName || 'Business'}`,
      status: 'completed',
      recipient: request.businessId,
      direction: '-',
      method: 'p2b'
    });

    // 5. Update sender balance
    const newSenderBalance = senderBalance - totalAmount;
    await updateUserDocument(request.senderUid, { walletBalance: newSenderBalance });

    // 6. Create business transaction (credit)
    await addTransaction({
      uid: business.uid,
      type: 'receive',
      amount: request.amount,
      description: request.description || `Payment from customer`,
      status: 'completed',
      sender: request.senderUid,
      direction: '+',
      method: 'p2b'
    });

    // 7. Update business balance
    const currentBusinessBalance = business.walletBalance || 0;
    await updateUserDocument(business.uid, { 
      walletBalance: currentBusinessBalance + request.amount 
    });

    // 8. Collect fee revenue
    if (feeBreakdown.totalFee > 0) {
      await autoCollectTransactionFee(
        feeBreakdown.totalFee,
        senderTxId,
        request.senderUid,
        'p2b',
        senderPremiumTier
      );
    }

    // 9. Success notification
    toast.success(`Payment sent to ${business.profile?.businessProfile?.businessName || 'business'}`);

    return {
      success: true,
      transactionId: senderTxId,
      fee: feeBreakdown.totalFee,
      netAmount: request.amount
    };

  } catch (error: any) {
    console.error('P2B transfer failed:', error);
    return {
      success: false,
      error: error.message || 'Transfer failed'
    };
  }
};

/**
 * Process B2P Transfer (Business → Personal User)
 */
export const processB2PTransfer = async (
  request: B2PTransferRequest,
  businessBalance: number,
  businessTier: string = 'basic'
): Promise<TransferResult> => {
  try {
    // 1. Find recipient
    let recipientUser: any = null;
    
    if (request.recipientUid) {
      recipientUser = await getUserDocument(request.recipientUid);
    } else if (request.recipientVAN) {
      // Find user by Virtual Account Number
      recipientUser = await getUserByVAN(request.recipientVAN);
    } else if (request.recipientPhoneNumber) {
      // Find user by phone number
      recipientUser = await getUserByPhoneNumber(request.recipientPhoneNumber);
    }

    if (!recipientUser) {
      return {
        success: false,
        error: 'Recipient not found'
      };
    }

    // 2. Calculate fees (B2P has special fees based on tier)
    const feeBreakdown = getFeeBreakdown(request.amount, 'b2p', businessTier);
    const totalAmount = request.amount + feeBreakdown.totalFee;

    // 3. Validate business has sufficient funds
    if (businessBalance < totalAmount) {
      return {
        success: false,
        error: `Insufficient business balance. Required: KES ${totalAmount.toFixed(2)}, Available: KES ${businessBalance.toFixed(2)}`
      };
    }

    // 4. Create business transaction (debit)
    const businessTxId = await addTransaction({
      uid: request.businessUid,
      type: 'send',
      amount: request.amount,
      fee: feeBreakdown.totalFee,
      netAmount: request.amount,
      description: `${request.transferType}: ${request.description}`,
      status: 'completed',
      recipient: recipientUser.uid,
      direction: '-',
      method: 'b2p'
    });

    // 5. Update business balance
    const newBusinessBalance = businessBalance - totalAmount;
    await updateUserDocument(request.businessUid, { walletBalance: newBusinessBalance });

    // 6. Create recipient transaction (credit)
    await addTransaction({
      uid: recipientUser.uid,
      type: 'receive',
      amount: request.amount,
      description: `${request.transferType} from business`,
      status: 'completed',
      sender: request.businessUid,
      direction: '+',
      method: 'b2p'
    });

    // 7. Update recipient balance
    const currentRecipientBalance = recipientUser.walletBalance || 0;
    await updateUserDocument(recipientUser.uid, { 
      walletBalance: currentRecipientBalance + request.amount 
    });

    // 8. Collect fee revenue (if any)
    if (feeBreakdown.totalFee > 0) {
      await autoCollectTransactionFee(
        feeBreakdown.totalFee,
        businessTxId,
        request.businessUid,
        'b2p',
        businessTier
      );
    }

    // 9. Record as business expense if applicable
    if (request.transferType === 'payroll') {
      await collectRevenueToAdminWallet({
        amount: request.amount * 0.01, // 1% payroll processing fee
        type: 'merchant_fee',
        sourceUserId: request.businessUid,
        description: `Payroll processing fee for ${request.description}`
      });
    }

    // 10. Success notification
    toast.success(`Payment sent to ${recipientUser.displayName || 'recipient'}`);

    return {
      success: true,
      transactionId: businessTxId,
      fee: feeBreakdown.totalFee,
      netAmount: request.amount
    };

  } catch (error: any) {
    console.error('B2P transfer failed:', error);
    return {
      success: false,
      error: error.message || 'Transfer failed'
    };
  }
};

/**
 * Process Bulk B2P Transfers (Payroll)
 */
export interface BulkB2PTransferRequest {
  businessUid: string;
  transfers: Array<{
    recipientUid?: string;
    recipientVAN?: string;
    recipientPhoneNumber?: string;
    amount: number;
    description: string;
  }>;
  batchDescription: string;
}

export interface BulkTransferResult {
  success: boolean;
  totalProcessed: number;
  totalFailed: number;
  results: Array<{
    recipient: string;
    success: boolean;
    transactionId?: string;
    error?: string;
  }>;
  totalAmount: number;
  totalFees: number;
}

export const processBulkB2PTransfer = async (
  request: BulkB2PTransferRequest,
  businessBalance: number,
  businessTier: string = 'basic'
): Promise<BulkTransferResult> => {
  const results: BulkTransferResult = {
    success: true,
    totalProcessed: 0,
    totalFailed: 0,
    results: [],
    totalAmount: 0,
    totalFees: 0
  };

  try {
    // Calculate total amount needed
    const totalRequired = request.transfers.reduce((sum, t) => {
      const fee = getFeeBreakdown(t.amount, 'b2p', businessTier).totalFee;
      return sum + t.amount + fee;
    }, 0);

    if (businessBalance < totalRequired) {
      results.success = false;
      results.results = request.transfers.map(t => ({
        recipient: t.recipientUid || t.recipientVAN || t.recipientPhoneNumber || 'unknown',
        success: false,
        error: 'Insufficient business balance for bulk transfer'
      }));
      return results;
    }

    // Process each transfer
    for (const transfer of request.transfers) {
      const result = await processB2PTransfer(
        {
          businessUid: request.businessUid,
          ...transfer,
          transferType: 'payroll'
        },
        businessBalance,
        businessTier
      );

      const recipientId = transfer.recipientUid || transfer.recipientVAN || transfer.recipientPhoneNumber || 'unknown';
      
      results.results.push({
        recipient: recipientId,
        success: result.success,
        transactionId: result.transactionId,
        error: result.error
      });

      if (result.success) {
        results.totalProcessed++;
        results.totalAmount += transfer.amount;
        results.totalFees += result.fee || 0;
        // Update businessBalance for next iteration
        businessBalance -= (transfer.amount + (result.fee || 0));
      } else {
        results.totalFailed++;
      }
    }

    results.success = results.totalFailed === 0;

    // Send summary notification
    if (results.totalProcessed > 0) {
      toast.success(`Bulk transfer complete: ${results.totalProcessed} succeeded, ${results.totalFailed} failed`);
    } else {
      toast.error(`Bulk transfer failed: All ${results.totalFailed} transfers failed`);
    }

    return results;

  } catch (error: any) {
    console.error('Bulk B2P transfer failed:', error);
    results.success = false;
    return results;
  }
};

/**
 * Helper: Find user by Virtual Account Number
 */
const getUserByVAN = async (van: string): Promise<any> => {
  // Implementation would query Firestore for user with matching VAN
  // For now, placeholder
  console.log('Looking up user by VAN:', van);
  return null;
};

/**
 * Helper: Find user by phone number
 */
const getUserByPhoneNumber = async (phoneNumber: string): Promise<any> => {
  // Implementation would query Firestore for user with matching phone
  // For now, placeholder
  console.log('Looking up user by phone:', phoneNumber);
  return null;
};
