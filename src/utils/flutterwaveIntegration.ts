/**
 * Flutterwave Payment Gateway Integration
 * Handles deposits, withdrawals, and payment processing via Flutterwave
 */

import axios from 'axios';

const FLUTTERWAVE_SECRET_KEY = process.env.VITE_FLUTTERWAVE_SECRET_KEY || '';
const FLUTTERWAVE_PUBLIC_KEY = process.env.VITE_FLUTTERWAVE_PUBLIC_KEY || '';
const FLUTTERWAVE_BASE_URL = 'https://api.flutterwave.com/v3';

export interface FlutterwavePaymentRequest {
  amount: number;
  currency: string;
  email: string;
  phoneNumber: string;
  name: string;
  txRef: string;
  redirectUrl?: string;
  metadata?: Record<string, any>;
}

export interface FlutterwavePaymentResponse {
  success: boolean;
  paymentLink?: string;
  transactionId?: string;
  error?: string;
}

export interface MpesaSTKPushRequest {
  amount: number;
  phoneNumber: string;
  accountReference: string; // VAN
  transactionDesc: string;
}

export interface BankTransferRequest {
  amount: number;
  email: string;
  txRef: string;
  duration?: number; // Account validity in hours
}

/**
 * Initialize standard payment (card, mobile money)
 */
export const initializePayment = async (
  request: FlutterwavePaymentRequest
): Promise<FlutterwavePaymentResponse> => {
  try {
    const response = await axios.post(
      `${FLUTTERWAVE_BASE_URL}/payments`,
      {
        tx_ref: request.txRef,
        amount: request.amount,
        currency: request.currency,
        redirect_url: request.redirectUrl || `${window.location.origin}/payment/callback`,
        payment_options: 'card,mobilemoneykenya,ussd,banktransfer',
        customer: {
          email: request.email,
          phonenumber: request.phoneNumber,
          name: request.name
        },
        customizations: {
          title: 'PhantomPay Deposit',
          description: 'Add funds to your PhantomPay wallet',
          logo: 'https://phantompay.app/logo.png'
        },
        meta: request.metadata
      },
      {
        headers: {
          Authorization: `Bearer ${FLUTTERWAVE_SECRET_KEY}`,
          'Content-Type': 'application/json'
        }
      }
    );

    if (response.data.status === 'success') {
      return {
        success: true,
        paymentLink: response.data.data.link,
        transactionId: response.data.data.id
      };
    }

    return {
      success: false,
      error: response.data.message || 'Payment initialization failed'
    };
  } catch (error: any) {
    console.error('Flutterwave payment initialization error:', error);
    return {
      success: false,
      error: error.response?.data?.message || 'Payment initialization failed'
    };
  }
};

/**
 * Initialize M-Pesa STK Push
 */
export const initiateMpesaSTKPush = async (
  request: MpesaSTKPushRequest
): Promise<FlutterwavePaymentResponse> => {
  try {
    const response = await axios.post(
      `${FLUTTERWAVE_BASE_URL}/charges?type=mobile_money_kenya`,
      {
        tx_ref: `mpesa_${Date.now()}`,
        amount: request.amount,
        currency: 'KES',
        network: 'mpesa',
        phone_number: request.phoneNumber,
        fullname: 'PhantomPay User',
        email: 'user@phantompay.app',
        meta: {
          accountReference: request.accountReference,
          description: request.transactionDesc
        }
      },
      {
        headers: {
          Authorization: `Bearer ${FLUTTERWAVE_SECRET_KEY}`,
          'Content-Type': 'application/json'
        }
      }
    );

    if (response.data.status === 'success') {
      return {
        success: true,
        transactionId: response.data.data.id
      };
    }

    return {
      success: false,
      error: response.data.message || 'M-Pesa push failed'
    };
  } catch (error: any) {
    console.error('M-Pesa STK push error:', error);
    return {
      success: false,
      error: error.response?.data?.message || 'M-Pesa push failed'
    };
  }
};

/**
 * Generate virtual bank account for deposit
 */
export const generateVirtualBankAccount = async (
  request: BankTransferRequest
): Promise<{
  success: boolean;
  accountNumber?: string;
  bankName?: string;
  accountName?: string;
  expiryDate?: Date;
  error?: string;
}> => {
  try {
    const response = await axios.post(
      `${FLUTTERWAVE_BASE_URL}/virtual-account-numbers`,
      {
        email: request.email,
        is_permanent: false,
        bvn: '12345678901', // For production, collect user BVN
        tx_ref: request.txRef,
        frequency: request.duration || 24
      },
      {
        headers: {
          Authorization: `Bearer ${FLUTTERWAVE_SECRET_KEY}`,
          'Content-Type': 'application/json'
        }
      }
    );

    if (response.data.status === 'success') {
      const data = response.data.data;
      return {
        success: true,
        accountNumber: data.account_number,
        bankName: data.bank_name,
        accountName: data.account_name,
        expiryDate: new Date(data.expiry_date)
      };
    }

    return {
      success: false,
      error: response.data.message || 'Virtual account generation failed'
    };
  } catch (error: any) {
    console.error('Virtual account generation error:', error);
    return {
      success: false,
      error: error.response?.data?.message || 'Virtual account generation failed'
    };
  }
};

/**
 * Verify payment transaction
 */
export const verifyTransaction = async (
  transactionId: string
): Promise<{
  success: boolean;
  status?: string;
  amount?: number;
  currency?: string;
  customer?: any;
  error?: string;
}> => {
  try {
    const response = await axios.get(
      `${FLUTTERWAVE_BASE_URL}/transactions/${transactionId}/verify`,
      {
        headers: {
          Authorization: `Bearer ${FLUTTERWAVE_SECRET_KEY}`
        }
      }
    );

    if (response.data.status === 'success') {
      const data = response.data.data;
      return {
        success: true,
        status: data.status,
        amount: data.amount,
        currency: data.currency,
        customer: data.customer
      };
    }

    return {
      success: false,
      error: response.data.message || 'Verification failed'
    };
  } catch (error: any) {
    console.error('Transaction verification error:', error);
    return {
      success: false,
      error: error.response?.data?.message || 'Verification failed'
    };
  }
};

/**
 * Process withdrawal/payout
 */
export const processWithdrawal = async (
  amount: number,
  phoneNumber: string,
  reference: string
): Promise<{
  success: boolean;
  transactionId?: string;
  error?: string;
}> => {
  try {
    const response = await axios.post(
      `${FLUTTERWAVE_BASE_URL}/transfers`,
      {
        account_bank: 'MPS', // M-Pesa code
        account_number: phoneNumber,
        amount: amount,
        currency: 'KES',
        narration: 'PhantomPay Withdrawal',
        reference: reference,
        callback_url: `${window.location.origin}/api/withdrawal/callback`,
        debit_currency: 'KES'
      },
      {
        headers: {
          Authorization: `Bearer ${FLUTTERWAVE_SECRET_KEY}`,
          'Content-Type': 'application/json'
        }
      }
    );

    if (response.data.status === 'success') {
      return {
        success: true,
        transactionId: response.data.data.id
      };
    }

    return {
      success: false,
      error: response.data.message || 'Withdrawal failed'
    };
  } catch (error: any) {
    console.error('Withdrawal error:', error);
    return {
      success: false,
      error: error.response?.data?.message || 'Withdrawal failed'
    };
  }
};

/**
 * Get transaction fee
 */
export const getTransactionFee = async (
  amount: number,
  currency: string = 'KES'
): Promise<{
  success: boolean;
  fee?: number;
  error?: string;
}> => {
  try {
    // Flutterwave charges approximately 1.4% + KES 50 for local transactions
    // This is an estimate - adjust based on your Flutterwave merchant rates
    const percentageFee = amount * 0.014;
    const flatFee = 50;
    const totalFee = percentageFee + flatFee;

    return {
      success: true,
      fee: Math.ceil(totalFee) // Round up to nearest shilling
    };
  } catch (error: any) {
    return {
      success: false,
      error: 'Fee calculation failed'
    };
  }
};

/**
 * Validate webhook signature
 */
export const validateWebhookSignature = (
  payload: string,
  signature: string,
  secretHash: string
): boolean => {
  const crypto = require('crypto');
  const hash = crypto
    .createHmac('sha256', secretHash)
    .update(payload)
    .digest('hex');
  
  return hash === signature;
};

/**
 * Handle Flutterwave webhook
 */
export const handleFlutterwaveWebhook = async (
  event: any
): Promise<{
  success: boolean;
  message: string;
}> => {
  try {
    const { event: eventType, data } = event;

    switch (eventType) {
      case 'charge.completed':
        // Payment successful
        console.log('✅ Payment completed:', data.tx_ref);
        return { success: true, message: 'Payment processed' };

      case 'transfer.completed':
        // Withdrawal successful
        console.log('✅ Withdrawal completed:', data.reference);
        return { success: true, message: 'Withdrawal processed' };

      case 'charge.failed':
        // Payment failed
        console.error('❌ Payment failed:', data.tx_ref);
        return { success: false, message: 'Payment failed' };

      default:
        console.log('📨 Unhandled webhook event:', eventType);
        return { success: true, message: 'Event received' };
    }
  } catch (error: any) {
    console.error('Webhook handling error:', error);
    return { success: false, message: 'Webhook processing failed' };
  }
};

/**
 * Get supported payment methods
 */
export const getSupportedPaymentMethods = () => {
  return [
    {
      id: 'mpesa',
      name: 'M-Pesa',
      type: 'mobile_money',
      icon: '📱',
      description: 'Pay with M-Pesa mobile money',
      fee: '1.4% + KES 50'
    },
    {
      id: 'card',
      name: 'Debit/Credit Card',
      type: 'card',
      icon: '💳',
      description: 'Visa, Mastercard, Verve',
      fee: '1.4% + KES 50'
    },
    {
      id: 'bank',
      name: 'Bank Transfer',
      type: 'bank_transfer',
      icon: '🏦',
      description: 'Direct bank transfer',
      fee: 'KES 50'
    },
    {
      id: 'ussd',
      name: 'USSD',
      type: 'ussd',
      icon: '📞',
      description: 'Pay via USSD code',
      fee: 'KES 30'
    }
  ];
};
