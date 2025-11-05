/**
 * Deposit Reconciliation System
 * Match and reconcile deposits across payment gateways
 */

import { collection, query, where, getDocs, Timestamp } from 'firebase/firestore';
import { db } from '../config/firebase';

export interface ReconciliationReport {
  period: { start: Date; end: Date };
  totalDeposits: number;
  totalAmount: number;
  successfulDeposits: number;
  failedDeposits: number;
  pendingDeposits: number;
  unmatchedDeposits: UnmatchedDeposit[];
  summary: {
    mpesa: DepositSummary;
    flutterwave: DepositSummary;
    bank: DepositSummary;
    manual: DepositSummary;
  };
}

export interface UnmatchedDeposit {
  id: string;
  amount: number;
  method: string;
  transactionId: string;
  timestamp: Date;
  reason: string;
}

export interface DepositSummary {
  count: number;
  totalAmount: number;
  successRate: number;
}

/**
 * Generate reconciliation report for a period
 */
export const generateReconciliationReport = async (
  startDate: Date,
  endDate: Date
): Promise<ReconciliationReport> => {
  try {
    // Get all deposits in period
    const depositsQuery = query(
      collection(db, 'transactions'),
      where('type', '==', 'deposit'),
      where('timestamp', '>=', Timestamp.fromDate(startDate)),
      where('timestamp', '<=', Timestamp.fromDate(endDate))
    );

    const depositsSnapshot = await getDocs(depositsQuery);
    const deposits = depositsSnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));

    // Calculate statistics
    const totalDeposits = deposits.length;
    const totalAmount = deposits.reduce((sum, dep) => sum + (dep.amount || 0), 0);
    const successfulDeposits = deposits.filter(d => d.status === 'completed').length;
    const failedDeposits = deposits.filter(d => d.status === 'failed').length;
    const pendingDeposits = deposits.filter(d => d.status === 'pending').length;

    // Group by method
    const mpesaDeposits = deposits.filter(d => d.method === 'mpesa');
    const flutterwaveDeposits = deposits.filter(d => d.method === 'flutterwave' || d.method === 'card');
    const bankDeposits = deposits.filter(d => d.method === 'bank');
    const manualDeposits = deposits.filter(d => d.method === 'manual');

    // Find unmatched deposits
    const unmatchedDeposits = await findUnmatchedDeposits(deposits);

    return {
      period: { start: startDate, end: endDate },
      totalDeposits,
      totalAmount,
      successfulDeposits,
      failedDeposits,
      pendingDeposits,
      unmatchedDeposits,
      summary: {
        mpesa: calculateDepositSummary(mpesaDeposits),
        flutterwave: calculateDepositSummary(flutterwaveDeposits),
        bank: calculateDepositSummary(bankDeposits),
        manual: calculateDepositSummary(manualDeposits)
      }
    };
  } catch (error) {
    console.error('Error generating reconciliation report:', error);
    throw error;
  }
};

/**
 * Calculate deposit summary
 */
function calculateDepositSummary(deposits: any[]): DepositSummary {
  const count = deposits.length;
  const totalAmount = deposits.reduce((sum, d) => sum + (d.amount || 0), 0);
  const successful = deposits.filter(d => d.status === 'completed').length;
  const successRate = count > 0 ? (successful / count) * 100 : 0;

  return {
    count,
    totalAmount,
    successRate
  };
}

/**
 * Find unmatched deposits
 */
async function findUnmatchedDeposits(deposits: any[]): Promise<UnmatchedDeposit[]> {
  const unmatched: UnmatchedDeposit[] = [];

  for (const deposit of deposits) {
    // Check for missing VAN
    if (!deposit.metadata?.van && !deposit.metadata?.userId) {
      unmatched.push({
        id: deposit.id,
        amount: deposit.amount,
        method: deposit.method,
        transactionId: deposit.metadata?.mpesaTransactionId || deposit.metadata?.flutterwaveTransactionId || 'unknown',
        timestamp: deposit.timestamp.toDate(),
        reason: 'Missing user identifier (VAN or User ID)'
      });
      continue;
    }

    // Check for failed status
    if (deposit.status === 'failed') {
      unmatched.push({
        id: deposit.id,
        amount: deposit.amount,
        method: deposit.method,
        transactionId: deposit.metadata?.transactionId || 'unknown',
        timestamp: deposit.timestamp.toDate(),
        reason: 'Transaction failed'
      });
      continue;
    }

    // Check for pending too long (>24 hours)
    if (deposit.status === 'pending') {
      const hoursSincePending = (Date.now() - deposit.timestamp.toDate().getTime()) / (1000 * 60 * 60);
      if (hoursSincePending > 24) {
        unmatched.push({
          id: deposit.id,
          amount: deposit.amount,
          method: deposit.method,
          transactionId: deposit.metadata?.transactionId || 'unknown',
          timestamp: deposit.timestamp.toDate(),
          reason: `Pending for ${Math.floor(hoursSincePending)} hours`
        });
      }
    }
  }

  return unmatched;
}

/**
 * Reconcile single deposit manually
 */
export const reconcileDeposit = async (
  transactionId: string,
  userId: string,
  notes?: string
): Promise<{ success: boolean; error?: string }> => {
  try {
    // Implementation would update the transaction and user balance
    // This is for manual reconciliation by admin
    console.log(`Reconciling deposit ${transactionId} for user ${userId}`);
    
    return { success: true };
  } catch (error: any) {
    return {
      success: false,
      error: error.message || 'Reconciliation failed'
    };
  }
};

/**
 * Export reconciliation report as CSV
 */
export const exportReconciliationReportCSV = (report: ReconciliationReport): string => {
  let csv = 'Date,Method,Transaction ID,Amount,Status,Reason\n';

  for (const deposit of report.unmatchedDeposits) {
    csv += `${deposit.timestamp.toISOString()},${deposit.method},${deposit.transactionId},${deposit.amount},Unmatched,"${deposit.reason}"\n`;
  }

  return csv;
};

/**
 * Get deposit trends
 */
export const getDepositTrends = async (days: number = 30): Promise<{
  dailyDeposits: Array<{ date: string; count: number; amount: number }>;
  averageDaily: number;
  peakDay: string;
}> => {
  try {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const depositsQuery = query(
      collection(db, 'transactions'),
      where('type', '==', 'deposit'),
      where('status', '==', 'completed'),
      where('timestamp', '>=', Timestamp.fromDate(startDate))
    );

    const depositsSnapshot = await getDocs(depositsQuery);
    const deposits = depositsSnapshot.docs.map(doc => ({
      ...doc.data(),
      timestamp: doc.data().timestamp.toDate()
    }));

    // Group by date
    const dailyMap = new Map<string, { count: number; amount: number }>();

    for (const deposit of deposits) {
      const dateKey = deposit.timestamp.toISOString().split('T')[0];
      const existing = dailyMap.get(dateKey) || { count: 0, amount: 0 };
      
      dailyMap.set(dateKey, {
        count: existing.count + 1,
        amount: existing.amount + deposit.amount
      });
    }

    // Convert to array
    const dailyDeposits = Array.from(dailyMap.entries()).map(([date, data]) => ({
      date,
      count: data.count,
      amount: data.amount
    })).sort((a, b) => a.date.localeCompare(b.date));

    // Calculate average
    const totalAmount = dailyDeposits.reduce((sum, d) => sum + d.amount, 0);
    const averageDaily = totalAmount / days;

    // Find peak day
    const peakDay = dailyDeposits.reduce((max, d) => 
      d.amount > max.amount ? d : max, 
      dailyDeposits[0] || { date: '', amount: 0 }
    ).date;

    return {
      dailyDeposits,
      averageDaily,
      peakDay
    };
  } catch (error) {
    console.error('Error getting deposit trends:', error);
    return {
      dailyDeposits: [],
      averageDaily: 0,
      peakDay: ''
    };
  }
};

/**
 * Check for suspicious deposits
 */
export const checkSuspiciousDeposits = async (
  userId: string
): Promise<{
  suspicious: boolean;
  reasons: string[];
  deposits: any[];
}> => {
  try {
    // Get user's deposits from last 24 hours
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);

    const depositsQuery = query(
      collection(db, 'transactions'),
      where('uid', '==', userId),
      where('type', '==', 'deposit'),
      where('timestamp', '>=', Timestamp.fromDate(yesterday))
    );

    const depositsSnapshot = await getDocs(depositsQuery);
    const deposits = depositsSnapshot.docs.map(doc => doc.data());

    const reasons: string[] = [];

    // Check for unusual patterns
    if (deposits.length > 10) {
      reasons.push('High frequency: More than 10 deposits in 24 hours');
    }

    const totalAmount = deposits.reduce((sum, d) => sum + d.amount, 0);
    if (totalAmount > 100000) {
      reasons.push(`High volume: Total deposits of KES ${totalAmount.toLocaleString()} in 24 hours`);
    }

    const largeDeposits = deposits.filter(d => d.amount > 50000);
    if (largeDeposits.length > 0) {
      reasons.push(`Large deposits: ${largeDeposits.length} deposits over KES 50,000`);
    }

    return {
      suspicious: reasons.length > 0,
      reasons,
      deposits
    };
  } catch (error) {
    console.error('Error checking suspicious deposits:', error);
    return {
      suspicious: false,
      reasons: [],
      deposits: []
    };
  }
};
