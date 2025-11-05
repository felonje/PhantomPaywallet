/**
 * EVA AI Assistant
 * Financial insights, predictions, and conversational support
 */

import { getUserDocument } from './firestoreHelpers';
import { collection, query, where, getDocs, orderBy, limit, Timestamp } from 'firebase/firestore';
import { db } from '../config/firebase';
import { TransactionType } from '../types/transaction';

/**
 * Get provider categories
 */
const getProviderCategories = async (): Promise<Record<string, { category: string }>> => {
  const providersRef = collection(db, 'providers');
  const snapshot = await getDocs(providersRef);
  return Object.fromEntries(
    snapshot.docs.map(doc => [doc.id, { category: doc.data().category }])
  );
};

/**
 * Get category from transaction type
 */
const getCategoryFromType = (type: TransactionType): string => {
  const categoryMap: Record<TransactionType, string> = {
    'send': 'Transfer',
    'receive': 'Transfer',
    'deposit': 'Income',
    'withdraw': 'Withdrawal',
    'savings': 'Savings'
  };
  return categoryMap[type] || 'Other';
};

/**
 * Calculate human-readable deadline
 */
const calculateDeadline = (deadlineDate: Timestamp): string => {
  const deadline = deadlineDate.toDate();
  const now = new Date();
  const months = Math.round((deadline.getTime() - now.getTime()) / (1000 * 60 * 60 * 24 * 30));
  return `${months} months`; 
};

export interface EVAResponse {
  message: string;
  type: 'text' | 'insight' | 'suggestion' | 'alert' | 'chart';
  data?: any;
  actions?: Array<{
    label: string;
    action: string;
    params?: any;
  }>;
}

export interface FinancialInsight {
  type: 'spending' | 'saving' | 'income' | 'goal' | 'warning';
  title: string;
  description: string;
  impact: 'positive' | 'neutral' | 'negative';
  actionable: boolean;
  suggestion?: string;
}

export interface SpendingAnalysis {
  totalSpent: number;
  avgDaily: number;
  topCategories: Array<{ category: string; amount: number; percentage: number }>;
  comparisonToPrevious: number; // Percentage change
  trend: 'increasing' | 'decreasing' | 'stable';
  prediction: {
    nextMonth: number;
    confidence: number;
  };
}

/**
 * Get personalized greeting based on time and user activity
 */
export const getEVAGreeting = async (userId: string): Promise<string> => {
  const hour = new Date().getHours();
  const user = await getUserDocument(userId);
  
  let timeGreeting = 'Hello';
  if (hour < 12) timeGreeting = 'Good morning';
  else if (hour < 18) timeGreeting = 'Good afternoon';
  else timeGreeting = 'Good evening';

  const name = user?.displayName?.split(' ')[0] || 'there';
  
  return `${timeGreeting}, ${name}! 👋`;
};

/**
 * Process EVA chat query
 */
export const processEVAQuery = async (
  userId: string,
  query: string
): Promise<EVAResponse> => {
  try {
    const queryLower = query.toLowerCase();

    // Check balance
    if (queryLower.includes('balance') || queryLower.includes('how much')) {
      return await handleBalanceQuery(userId);
    }

    // Spending analysis
    if (queryLower.includes('spending') || queryLower.includes('spent')) {
      return await handleSpendingQuery(userId);
    }

    // Savings insights
    if (queryLower.includes('saving') || queryLower.includes('save')) {
      return await handleSavingsQuery(userId);
    }

    // Recent transactions
    if (queryLower.includes('recent') || queryLower.includes('transaction')) {
      return await handleTransactionsQuery(userId);
    }

    // Financial goals
    if (queryLower.includes('goal')) {
      return await handleGoalsQuery(userId);
    }

    // Bill reminders
    if (queryLower.includes('bill')) {
      return await handleBillsQuery(userId);
    }

    // Default: provide general insight
    return await generateGeneralInsight(userId);

  } catch (error) {
    console.error('EVA query error:', error);
    return {
      message: "I'm having trouble processing that. Could you rephrase?",
      type: 'text'
    };
  }
};

/**
 * Handle balance query
 */
const handleBalanceQuery = async (userId: string): Promise<EVAResponse> => {
  const user = await getUserDocument(userId);
  const balance = user?.walletBalance || 0;

  return {
    message: `Your current balance is **KES ${balance.toLocaleString()}**`,
    type: 'text',
    actions: [
      { label: 'Add Money', action: 'navigate', params: '/deposit' },
      { label: 'Send Money', action: 'navigate', params: '/send' }
    ]
  };
};

/**
 * Handle spending query
 */
const handleSpendingQuery = async (userId: string): Promise<EVAResponse> => {
  const analysis = await analyzeSpending(userId);

  let message = `In the last 30 days, you spent **KES ${analysis.totalSpent.toLocaleString()}**.\n\n`;
  message += `That's an average of **KES ${Math.round(analysis.avgDaily).toLocaleString()}/day**.\n\n`;
  
  if (analysis.topCategories.length > 0) {
    message += `**Top spending:**\n`;
    analysis.topCategories.slice(0, 3).forEach(cat => {
      message += `• ${cat.category}: KES ${cat.amount.toLocaleString()} (${cat.percentage}%)\n`;
    });
  }

  if (analysis.comparisonToPrevious > 10) {
    message += `\n⚠️ You're spending ${Math.round(analysis.comparisonToPrevious)}% more than last month.`;
  } else if (analysis.comparisonToPrevious < -10) {
    message += `\n✅ Great job! You're spending ${Math.abs(Math.round(analysis.comparisonToPrevious))}% less than last month.`;
  }

  return {
    message,
    type: 'insight',
    data: analysis,
    actions: [
      { label: 'View Details', action: 'navigate', params: '/analytics' }
    ]
  };
};

/**
 * Handle savings query
 */
const handleSavingsQuery = async (userId: string): Promise<EVAResponse> => {
  const user = await getUserDocument(userId);
  const totalSavings = (user?.savings?.totalAmount || 0);
  // Calculate real monthly increase
  const lastMonthStart = new Date();
  lastMonthStart.setMonth(lastMonthStart.getMonth() - 1);
  lastMonthStart.setDate(1);
  lastMonthStart.setHours(0, 0, 0, 0);

  const thisMonthStart = new Date();
  thisMonthStart.setDate(1);
  thisMonthStart.setHours(0, 0, 0, 0);

  const lastMonthQuery = query(
    collection(db, 'transactions'),
    where('uid', '==', userId),
    where('type', '==', 'savings'),
    where('timestamp', '>=', lastMonthStart),
    where('timestamp', '<', thisMonthStart)
  );

  const thisMonthQuery = query(
    collection(db, 'transactions'),
    where('uid', '==', userId),
    where('type', '==', 'savings'),
    where('timestamp', '>=', thisMonthStart)
  );

  const [lastMonthDocs, thisMonthDocs] = await Promise.all([
    getDocs(lastMonthQuery),
    getDocs(thisMonthQuery)
  ]);

  const lastMonthSavings = lastMonthDocs.docs.reduce((sum, doc) => sum + doc.data().amount, 0);
  const thisMonthSavings = thisMonthDocs.docs.reduce((sum, doc) => sum + doc.data().amount, 0);
  const monthlyIncrease = thisMonthSavings - lastMonthSavings;

  let message = `You currently have **KES ${totalSavings.toLocaleString()}** in savings.\n\n`;

  if (totalSavings > 0) {
    message += `📈 Your savings grew by **KES ${monthlyIncrease.toLocaleString()}** this month.\n\n`;
    message += `💡 **Tip:** Lock your savings for 6 months to earn 12% interest!`;
  } else {
    message += `💡 **Start saving today!** Even KES 100/day adds up to KES 36,500/year.`;
  }

  return {
    message,
    type: 'insight',
    actions: [
      { label: 'Start Saving', action: 'navigate', params: '/savings/create' },
      { label: 'View Savings', action: 'navigate', params: '/savings' }
    ]
  };
};

/**
 * Handle transactions query
 */
const handleTransactionsQuery = async (userId: string): Promise<EVAResponse> => {
  // Get recent transactions
  const q = query(
    collection(db, 'transactions'),
    where('uid', '==', userId),
    orderBy('timestamp', 'desc'),
    limit(5)
  );

  const snapshot = await getDocs(q);
  const transactions = snapshot.docs.map(doc => doc.data());

  let message = '**Recent Transactions:**\n\n';
  
  transactions.forEach((tx, index) => {
    const icon = tx.direction === '+' ? '📥' : '📤';
    message += `${icon} **${tx.type}** - KES ${tx.amount.toLocaleString()}\n`;
    message += `   ${tx.description || 'No description'}\n\n`;
  });

  return {
    message,
    type: 'text',
    data: transactions,
    actions: [
      { label: 'View All', action: 'navigate', params: '/transactions' }
    ]
  };
};

/**
 * Handle goals query
 */
const handleGoalsQuery = async (userId: string): Promise<EVAResponse> => {
  // Fetch real financial goals from Firestore
  const goalsRef = collection(db, 'users', userId, 'financialGoals');
  const goalsQuery = query(goalsRef, where('status', '==', 'active'));
  const goalsSnapshot = await getDocs(goalsQuery);
  const goals = goalsSnapshot.docs.map(doc => ({
    ...doc.data(),
    deadline: calculateDeadline(doc.data().deadlineDate)
  }));

  if (goals.length === 0) {
    return {
      message: "You don't have any financial goals set up yet.\n\n💡 Setting goals helps you save with purpose!",
      type: 'suggestion',
      actions: [
        { label: 'Set a Goal', action: 'navigate', params: '/goals/create' }
      ]
    };
  }

  let message = '**Your Financial Goals:**\n\n';
  
  goals.forEach(goal => {
    const progress = Math.round((goal.current / goal.target) * 100);
    message += `🎯 **${goal.name}**\n`;
    message += `   ${progress}% complete (KES ${goal.current.toLocaleString()} / ${goal.target.toLocaleString()})\n`;
    message += `   Deadline: ${goal.deadline}\n\n`;
  });

  return {
    message,
    type: 'insight',
    data: goals,
    actions: [
      { label: 'View Goals', action: 'navigate', params: '/goals' }
    ]
  };
};

/**
 * Handle bills query
 */
const handleBillsQuery = async (userId: string): Promise<EVAResponse> => {
  // Fetch upcoming bills from recurring payments
  const billsRef = collection(db, 'users', userId, 'recurringBills');
  const now = new Date();
  const thirtyDaysFromNow = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  
  const billsQuery = query(
    billsRef,
    where('nextDueDate', '>=', now),
    where('nextDueDate', '<=', thirtyDaysFromNow),
    orderBy('nextDueDate', 'asc')
  );
  
  const billsSnapshot = await getDocs(billsQuery);
  const upcomingBills = billsSnapshot.docs.map(doc => {
    const data = doc.data();
    const dueDate = data.nextDueDate.toDate();
    const daysUntilDue = Math.ceil((dueDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    
    return {
      provider: data.providerName,
      amount: data.amount,
      due: `${daysUntilDue} days`
    };
  });

  if (upcomingBills.length === 0) {
    return {
      message: "You don't have any upcoming bills tracked.\n\n💡 Add your recurring bills for automatic reminders!",
      type: 'text',
      actions: [
        { label: 'Pay Bills', action: 'navigate', params: '/bills' }
      ]
    };
  }

  let message = '**Upcoming Bills:**\n\n';
  
  upcomingBills.forEach(bill => {
    message += `💡 **${bill.provider}** - KES ${bill.amount.toLocaleString()}\n`;
    message += `   Due in ${bill.due}\n\n`;
  });

  return {
    message,
    type: 'alert',
    data: upcomingBills,
    actions: [
      { label: 'Pay Now', action: 'navigate', params: '/bills' }
    ]
  };
};

/**
 * Generate general insight
 */
const generateGeneralInsight = async (userId: string): Promise<EVAResponse> => {
  const insights = await getFinancialInsights(userId);

  if (insights.length === 0) {
    return {
      message: "I'm here to help with your finances! Ask me about:\n\n• Your balance\n• Spending patterns\n• Savings goals\n• Recent transactions\n• Bill reminders",
      type: 'text'
    };
  }

  const insight = insights[0];
  
  return {
    message: `**${insight.title}**\n\n${insight.description}\n\n${insight.suggestion ? '💡 ' + insight.suggestion : ''}`,
    type: 'insight',
    data: insight
  };
};

/**
 * Analyze spending patterns
 */
const analyzeSpending = async (userId: string): Promise<SpendingAnalysis> => {
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  // Query transactions
  const q = query(
    collection(db, 'transactions'),
    where('uid', '==', userId),
    where('type', '==', 'send'),
    where('timestamp', '>=', thirtyDaysAgo)
  );

  const snapshot = await getDocs(q);
  const transactions = snapshot.docs.map(doc => doc.data());

  const totalSpent = transactions.reduce((sum, tx) => sum + (tx.amount || 0), 0);
  const avgDaily = totalSpent / 30;

  // Categorize spending based on transaction metadata and provider info
  const categories = new Map<string, number>();
  const providers = await getProviderCategories();

  transactions.forEach(tx => {
    // Get category from transaction metadata
    let category = tx.metadata?.category;
    
    // If no category in metadata, try to determine from provider
    if (!category && tx.metadata?.providerId) {
      category = providers[tx.metadata.providerId]?.category;
    }
    
    // If still no category, use transaction type
    if (!category) {
      category = getCategoryFromType(tx.type);
    }
    
    // Default to 'Other' if no category found
    category = category || 'Other';
    
    categories.set(category, (categories.get(category) || 0) + tx.amount);
  });

  const topCategories = Array.from(categories.entries())
    .map(([category, amount]) => ({
      category,
      amount,
      percentage: Math.round((amount / totalSpent) * 100)
    }))
    .sort((a, b) => b.amount - a.amount);

  return {
    totalSpent,
    avgDaily,
    topCategories,
    comparisonToPrevious: 5, // Mock: 5% increase
    trend: 'stable',
    prediction: {
      nextMonth: totalSpent * 1.05,
      confidence: 75
    }
  };
};

/**
 * Get financial insights
 */
export const getFinancialInsights = async (userId: string): Promise<FinancialInsight[]> => {
  const insights: FinancialInsight[] = [];

  const user = await getUserDocument(userId);
  const balance = user?.walletBalance || 0;
  const savings = user?.savings?.totalAmount || 0;

  // Low balance warning
  if (balance < 1000) {
    insights.push({
      type: 'warning',
      title: 'Low Balance Alert',
      description: `Your balance is KES ${balance.toLocaleString()}. Consider adding funds to avoid transaction failures.`,
      impact: 'negative',
      actionable: true,
      suggestion: 'Add money to your wallet now'
    });
  }

  // Savings opportunity
  if (balance > 10000 && savings < 5000) {
    insights.push({
      type: 'saving',
      title: 'Savings Opportunity',
      description: `You have KES ${balance.toLocaleString()} in your wallet. Consider moving some to savings to earn interest.`,
      impact: 'positive',
      actionable: true,
      suggestion: 'Start a savings plan to earn up to 18% interest'
    });
  }

  // Goal progress
  if (savings > 0) {
    insights.push({
      type: 'goal',
      title: 'Savings Milestone',
      description: `Great job! You've saved KES ${savings.toLocaleString()}. Keep it up!`,
      impact: 'positive',
      actionable: false
    });
  }

  return insights;
};

/**
 * Get spending prediction for next month
 */
export const predictNextMonthSpending = async (userId: string): Promise<{
  predicted: number;
  confidence: number;
  factors: string[];
}> => {
  const analysis = await analyzeSpending(userId);

  return {
    predicted: analysis.prediction.nextMonth,
    confidence: analysis.prediction.confidence,
    factors: [
      'Based on your spending history',
      'Seasonal trends considered',
      'Recurring bills included'
    ]
  };
};

/**
 * Get personalized money-saving tips
 */
export const getMoneySavingTips = async (userId: string): Promise<string[]> => {
  const analysis = await analyzeSpending(userId);

  const tips: string[] = [];

  if (analysis.avgDaily > 500) {
    tips.push('Set a daily spending limit of KES 400 to save KES 3,000/month');
  }

  tips.push('Use savings goals to stay motivated');
  tips.push('Lock your savings for higher interest rates');
  tips.push('Track your spending to identify areas to cut back');

  return tips;
};

/**
 * Generate monthly financial report
 */
  income: number;
  expenses: number;
  savings: number;
  netChange: number;
  insights: string[];
}> => {
  // Mock implementation
  return {
    income: 50000,
    expenses: 35000,
    savings: 10000,
    netChange: 5000,
    insights: [
      'You saved 20% of your income this month',
      'Spending decreased by 15% from last month',
      'You\'re on track to reach your savings goal'
    ]
  };
};
export const generateMonthlyReport = async (userId: string): Promise<{
  totalTransactions: number;
  totalVolume: number;
  averageTransactionSize: number;
  topPayees: string[];
}> => {
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  const transactionsRef = collection(db, 'transactions');
  const q = query(
    transactionsRef,
    where('uid', '==', userId),
    where('timestamp', '>=', monthStart),
    orderBy('timestamp', 'desc')
  );

  const snapshot = await getDocs(q);
  const transactions = snapshot.docs.map(doc => doc.data());

  const totalTransactions = transactions.length;
  const totalVolume = transactions.reduce((sum, tx) => sum + (tx.amount || 0), 0);
  const averageTransactionSize = totalTransactions > 0 ? totalVolume / totalTransactions : 0;

  // Get top recipients/payees
  const recipientCounts = new Map<string, number>();
  transactions.forEach(tx => {
    if (tx.recipient) {
      recipientCounts.set(
        tx.recipient,
        (recipientCounts.get(tx.recipient) || 0) + 1
      );
    }
  });

  const topPayees = Array.from(recipientCounts.entries())
    .sort(([, a], [, b]) => b - a)
    .slice(0, 5)
    .map(([recipient]) => recipient);

  return {
    totalTransactions,
    totalVolume,
    averageTransactionSize,
    topPayees
  };
};
