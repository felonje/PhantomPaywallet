/**
 * PhantomPay Public API
 * RESTful API for third-party integrations
 */

import { getUserDocument, addTransaction } from './firestoreHelpers';
import { processP2BTransfer } from './businessTransfers';
import { getUserByBusinessId } from './businessHelpers';
import { createPaymentLink } from './paymentLinkSystem';
import { createInvoice } from './invoiceGenerator';

export interface APIKey {
  id: string;
  businessId: string;
  key: string;
  secret: string;
  name: string;
  permissions: APIPermission[];
  rateLimit: number; // requests per hour
  requestCount: number;
  lastUsed?: Date;
  status: 'active' | 'suspended' | 'revoked';
  createdAt: Date;
  expiresAt?: Date;
}

export type APIPermission = 
  | 'read_balance'
  | 'read_transactions'
  | 'create_payment'
  | 'create_invoice'
  | 'create_payment_link'
  | 'read_customers'
  | 'webhooks';

export interface APIRequest {
  endpoint: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  headers: Record<string, string>;
  body?: any;
  apiKey: string;
}

export interface APIResponse {
  success: boolean;
  data?: any;
  error?: {
    code: string;
    message: string;
  };
  meta?: {
    requestId: string;
    timestamp: string;
    rateLimit: {
      limit: number;
      remaining: number;
      resetAt: string;
    };
  };
}

/**
 * Generate API key
 */
export const generateAPIKey = (): string => {
  const prefix = 'pk_live_';
  const randomString = Array.from({ length: 32 }, () => 
    Math.random().toString(36).charAt(2)
  ).join('');
  return prefix + randomString;
};

/**
 * Generate API secret
 */
export const generateAPISecret = (): string => {
  const prefix = 'sk_live_';
  const randomString = Array.from({ length: 48 }, () => 
    Math.random().toString(36).charAt(2)
  ).join('');
  return prefix + randomString;
};

/**
 * Validate API key
 */
export const validateAPIKey = async (apiKey: string): Promise<{
  valid: boolean;
  businessId?: string;
  permissions?: APIPermission[];
  error?: string;
}> => {
  try {
    // In production, query from database
    // For now, return mock validation
    if (!apiKey.startsWith('pk_live_') && !apiKey.startsWith('pk_test_')) {
      return { valid: false, error: 'Invalid API key format' };
    }

    // Mock business ID extraction
    const businessId = 'PH123456';
    const permissions: APIPermission[] = [
      'read_balance',
      'read_transactions',
      'create_payment',
      'create_invoice',
      'create_payment_link'
    ];

    return {
      valid: true,
      businessId,
      permissions
    };

  } catch (error: any) {
    return {
      valid: false,
      error: error.message || 'Validation failed'
    };
  }
};

/**
 * Check rate limit
 */
export const checkRateLimit = async (apiKey: string): Promise<{
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: Date;
}> => {
  // Mock implementation - would track in Redis/database
  return {
    allowed: true,
    limit: 1000,
    remaining: 950,
    resetAt: new Date(Date.now() + 3600000) // 1 hour from now
  };
};

/**
 * API Endpoints
 */

/**
 * GET /api/v1/balance
 * Get business account balance
 */
export const getBalance = async (businessId: string): Promise<APIResponse> => {
  try {
    const business = await getUserByBusinessId(businessId);
    
    if (!business) {
      return {
        success: false,
        error: {
          code: 'BUSINESS_NOT_FOUND',
          message: 'Business account not found'
        }
      };
    }

    return {
      success: true,
      data: {
        balance: business.walletBalance || 0,
        currency: 'KES',
        available: business.walletBalance || 0,
        pending: 0
      }
    };

  } catch (error: any) {
    return {
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: error.message || 'Failed to fetch balance'
      }
    };
  }
};

/**
 * GET /api/v1/transactions
 * Get business transactions
 */
export const getTransactions = async (
  businessId: string,
  params: {
    limit?: number;
    offset?: number;
    startDate?: Date;
    endDate?: Date;
    status?: string;
  } = {}
): Promise<APIResponse> => {
  try {
    // Implementation would query transactions with filters
    return {
      success: true,
      data: {
        transactions: [],
        total: 0,
        hasMore: false
      }
    };

  } catch (error: any) {
    return {
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: error.message || 'Failed to fetch transactions'
      }
    };
  }
};

/**
 * POST /api/v1/payments
 * Create payment request
 */
export const createPayment = async (
  businessId: string,
  paymentData: {
    amount: number;
    currency?: string;
    description?: string;
    customerEmail?: string;
    customerPhone?: string;
    metadata?: Record<string, any>;
  }
): Promise<APIResponse> => {
  try {
    // Create payment link
    const link = await createPaymentLink(businessId, {
      title: paymentData.description || 'Payment',
      description: paymentData.description,
      amount: paymentData.amount,
      allowCustomAmount: false,
      currency: paymentData.currency || 'KES',
      status: 'active',
      metadata: paymentData.metadata
    });

    return {
      success: true,
      data: {
        paymentId: link.id,
        paymentUrl: `https://phantompay.app/pay/${link.linkId}`,
        amount: paymentData.amount,
        currency: paymentData.currency || 'KES',
        status: 'pending'
      }
    };

  } catch (error: any) {
    return {
      success: false,
      error: {
        code: 'PAYMENT_CREATION_FAILED',
        message: error.message || 'Failed to create payment'
      }
    };
  }
};

/**
 * POST /api/v1/invoices
 * Create invoice
 */
export const createInvoiceAPI = async (
  businessId: string,
  invoiceData: {
    customer: {
      name: string;
      email: string;
      phone?: string;
      address?: string;
    };
    items: Array<{
      description: string;
      quantity: number;
      unitPrice: number;
    }>;
    taxRate?: number;
    dueDate?: Date;
    notes?: string;
  }
): Promise<APIResponse> => {
  try {
    const invoice = await createInvoice(businessId, {
      customer: invoiceData.customer,
      items: invoiceData.items.map(item => ({
        id: Math.random().toString(36).substring(7),
        ...item,
        total: item.quantity * item.unitPrice
      })),
      taxRate: invoiceData.taxRate || 0,
      dueDate: invoiceData.dueDate || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      paymentTerms: 'Net 30',
      currency: 'KES',
      status: 'sent',
      notes: invoiceData.notes
    });

    return {
      success: true,
      data: {
        invoiceId: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        amount: invoice.total,
        status: invoice.status
      }
    };

  } catch (error: any) {
    return {
      success: false,
      error: {
        code: 'INVOICE_CREATION_FAILED',
        message: error.message || 'Failed to create invoice'
      }
    };
  }
};

/**
 * POST /api/v1/transfer
 * Send money to customer
 */
export const transferToCustomer = async (
  businessId: string,
  transferData: {
    recipientPhone: string;
    amount: number;
    description?: string;
  }
): Promise<APIResponse> => {
  try {
    // Implementation would process B2P transfer
    return {
      success: true,
      data: {
        transferId: `TXN${Date.now()}`,
        amount: transferData.amount,
        recipient: transferData.recipientPhone,
        status: 'completed'
      }
    };

  } catch (error: any) {
    return {
      success: false,
      error: {
        code: 'TRANSFER_FAILED',
        message: error.message || 'Failed to process transfer'
      }
    };
  }
};

/**
 * Webhook configuration
 */
export interface WebhookConfig {
  id: string;
  businessId: string;
  url: string;
  events: WebhookEvent[];
  secret: string;
  status: 'active' | 'inactive';
  createdAt: Date;
}

export type WebhookEvent = 
  | 'payment.completed'
  | 'payment.failed'
  | 'invoice.paid'
  | 'transfer.completed'
  | 'balance.low';

/**
 * Send webhook
 */
export const sendWebhook = async (
  webhookConfig: WebhookConfig,
  event: WebhookEvent,
  data: any
): Promise<boolean> => {
  try {
    const payload = {
      event,
      data,
      timestamp: new Date().toISOString()
    };

    // In production, sign with webhook secret and send HTTP POST
    console.log(`📤 Webhook sent: ${event} to ${webhookConfig.url}`);
    
    return true;
  } catch (error) {
    console.error('Webhook delivery failed:', error);
    return false;
  }
};

/**
 * API Documentation structure
 */
export const API_DOCUMENTATION = {
  version: '1.0.0',
  baseUrl: 'https://api.phantompay.app/v1',
  authentication: {
    type: 'Bearer Token',
    description: 'Include your API key in the Authorization header: Bearer pk_live_xxxxx'
  },
  endpoints: [
    {
      method: 'GET',
      path: '/balance',
      description: 'Get account balance',
      authentication: true,
      rateLimit: '100 per hour'
    },
    {
      method: 'GET',
      path: '/transactions',
      description: 'List transactions',
      authentication: true,
      rateLimit: '100 per hour',
      parameters: {
        limit: 'number (default: 20)',
        offset: 'number (default: 0)',
        status: 'string (completed, pending, failed)'
      }
    },
    {
      method: 'POST',
      path: '/payments',
      description: 'Create payment request',
      authentication: true,
      rateLimit: '50 per hour',
      body: {
        amount: 'number (required)',
        currency: 'string (default: KES)',
        description: 'string',
        customerEmail: 'string',
        metadata: 'object'
      }
    },
    {
      method: 'POST',
      path: '/invoices',
      description: 'Create invoice',
      authentication: true,
      rateLimit: '50 per hour'
    },
    {
      method: 'POST',
      path: '/transfer',
      description: 'Transfer to customer',
      authentication: true,
      rateLimit: '20 per hour'
    }
  ]
};
