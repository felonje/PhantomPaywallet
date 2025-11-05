// Dashboard Utilities for Dynamic Personalization
import { supabase } from '../lib/supabase';

export interface DashboardWidget {
  id: string;
  type: 'balance' | 'transactions' | 'savings' | 'loans' | 'achievements' | 'quick_actions' | 'insights' | 'goals' | 'airtime';
  title: string;
  data: Record<string, unknown>;
  position: { x: number; y: number; w: number; h: number };
  isVisible: boolean;
  isCustomizable: boolean;
  lastUpdated: Date;
}

export interface QuickAction {
  id: string;
  name: string;
  href: string;
  icon: string;
  color: string;
  description: string;
  isEnabled: boolean;
  frequency: number; // 0-1 scale representing usage frequency
  lastUsed?: Date;
  category: 'transfer' | 'deposit' | 'withdraw' | 'savings' | 'loans' | 'utilities' | 'premium' | 'airtime' | 'data';
}

export interface DashboardInsight {
  id: string;
  type: 'spending' | 'savings' | 'income' | 'goals' | 'premium' | 'security';
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'success' | 'error';
  action?: {
    text: string;
    href: string;
  };
  createdAt: Date;
  expiresAt?: Date;
}

export interface SpendingPattern {
  category: string;
  amount: number;
  percentage: number;
  trend: 'up' | 'down' | 'stable';
  changePercent: number;
}

export interface FinancialGoal {
  id: string;
  title: string;
  targetAmount: number;
  currentAmount: number;
  targetDate: Date;
  category: 'emergency' | 'vacation' | 'education' | 'home' | 'retirement' | 'other';
  priority: 'low' | 'medium' | 'high';
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

// Dynamic quick actions based on user behavior
export const getPersonalizedQuickActions = async (userId: string): Promise<QuickAction[]> => {
  if (!userId) {
    console.error('User ID is required');
    return [];
  }

  try {
    // Get user's most frequent actions
    const { data: userActions, error } = await supabase
      .from('user_actions')
      .select('action_type, count, last_used')
      .eq('user_id', userId)
      .order('count', { ascending: false })
      .limit(4);

    if (error) {
      console.error('Error fetching user actions:', error);
      throw error;
    }

    // Default actions that should always be available
    const defaultActions: QuickAction[] = [
      {
        id: 'transfer',
        name: 'Transfer',
        href: '/transfer',
        icon: 'Send',
        color: 'from-blue-500 to-blue-600',
        description: 'Send money',
        isEnabled: true,
        frequency: 0.8,
        category: 'transfer'
      },
      {
        id: 'deposit',
        name: 'Deposit',
        href: '/deposit',
        icon: 'Plus',
        color: 'from-green-500 to-green-600',
        description: 'Add money',
        isEnabled: true,
        frequency: 0.6,
        category: 'deposit'
      },
      {
        id: 'withdraw',
        name: 'Withdraw',
        href: '/withdraw',
        icon: 'Minus',
        color: 'from-red-500 to-red-600',
        description: 'Withdraw money',
        isEnabled: true,
        frequency: 0.5,
        category: 'withdraw'
      },
      {
        id: 'savings',
        name: 'Savings',
        href: '/savings',
        icon: 'PiggyBank',
        color: 'from-purple-500 to-purple-600',
        description: 'Manage savings',
        isEnabled: true,
        frequency: 0.4,
        category: 'savings'
      },
      {
        id: 'airtime',
        name: 'Airtime',
        href: '/airtime',
        icon: 'Phone',
        color: 'from-orange-500 to-orange-600',
        description: 'Buy airtime',
        isEnabled: true,
        frequency: 0.7,
        category: 'airtime'
      },
      {
        id: 'data',
        name: 'Data',
        href: '/data',
        icon: 'Wifi',
        color: 'from-indigo-500 to-indigo-600',
        description: 'Buy data bundle',
        isEnabled: true,
        frequency: 0.6,
        category: 'data'
      },
      {
        id: 'qr_pay',
        name: 'QR Pay',
        href: '/qr-pay',
        icon: 'QrCode',
        color: 'from-teal-500 to-teal-600',
        description: 'Scan to pay',
        isEnabled: true,
        frequency: 0.3,
        category: 'transfer'
      },
      {
        id: 'eva',
        name: 'EVA',
        href: '/ai-assistant',
        icon: 'Bot',
        color: 'from-pink-500 to-pink-600',
        description: 'AI Assistant',
        isEnabled: true,
        frequency: 0.2,
        category: 'premium'
      }
    ];

    // If we have user action data, prioritize those actions
    if (userActions?.length > 0) {
      const actionMap = new Map<string, QuickAction>();
      defaultActions.forEach(action => {
        actionMap.set(action.id, { ...action }); // Create a copy to avoid modifying the default
      });

      // Update frequencies based on user actions
      userActions.forEach(({ action_type, count }) => {
        const normalizedFrequency = Math.min(count / 100, 1); // Ensure frequency is between 0-1
        const action = actionMap.get(action_type);
        if (action) {
          action.frequency = normalizedFrequency;
          action.lastUsed = new Date();
        }
      });

      // Convert to array, sort by frequency, and return top 6 actions
      return Array.from(actionMap.values())
        .sort((a, b) => b.frequency - a.frequency)
        .slice(0, 6);
    }

    // If no user data, return default actions sorted by default frequency
    return defaultActions
      .sort((a, b) => b.frequency - a.frequency)
      .slice(0, 6);
  } catch (error) {
    console.error('Error in getPersonalizedQuickActions:', error);
    // Return default actions as fallback, sorted by default frequency
    return [
      {
        id: 'transfer',
        name: 'Transfer',
        href: '/transfer',
        icon: 'Send',
        color: 'from-blue-500 to-blue-600',
        description: 'Send money',
        isEnabled: true,
        frequency: 0.8,
        category: 'transfer'
      },
      {
        id: 'deposit',
        name: 'Deposit',
        href: '/deposit',
        icon: 'Plus',
        color: 'from-green-500 to-green-600',
        description: 'Add money',
        isEnabled: true,
        frequency: 0.6,
        category: 'deposit'
      },
      {
        id: 'withdraw',
        name: 'Withdraw',
        href: '/withdraw',
        icon: 'Minus',
        color: 'from-red-500 to-red-600',
        description: 'Withdraw money',
        isEnabled: true,
        frequency: 0.5,
        category: 'withdraw'
      },
      {
        id: 'savings',
        name: 'Savings',
        href: '/savings',
        icon: 'PiggyBank',
        color: 'from-purple-500 to-purple-600',
        description: 'Manage savings',
        isEnabled: true,
        frequency: 0.4,
        category: 'savings'
      },
      {
        id: 'airtime',
        name: 'Airtime',
        href: '/airtime',
        icon: 'Phone',
        color: 'from-orange-500 to-orange-600',
        description: 'Buy airtime',
        isEnabled: true,
        frequency: 0.7,
        category: 'airtime'
      },
      {
        id: 'data',
        name: 'Data',
        href: '/data',
        icon: 'Wifi',
        color: 'from-indigo-500 to-indigo-600',
        description: 'Buy data bundle',
        isEnabled: true,
        frequency: 0.6,
        category: 'data'
      }
    ];
  }
};

// Generate personalized insights
export const generateDashboardInsights = async (
  userId: string,
  userData: {
    balance: number;
    savingsBalance: number;
    transactions: Array<{
      direction: string;
      amount: number;
      category?: string;
    }>;
    premiumStatus: boolean;
    goals: FinancialGoal[];
  }
): Promise<DashboardInsight[]> => {
  const insights: DashboardInsight[] = [];
  const now = new Date();

  // Check for low balance
  if (userData.balance < 1000) {
    insights.push({
      id: 'low-balance',
      type: 'spending',
      title: 'Low Balance',
      message: 'Your wallet balance is getting low. Consider adding more funds.',
      severity: 'warning',
      action: {
        text: 'Add Money',
        href: '/deposit'
      },
      createdAt: now
    });
  }

  // Check for savings opportunities
  if (userData.savingsBalance === 0 && userData.balance > 5000) {
    insights.push({
      id: 'savings-opportunity',
      type: 'savings',
      title: 'Start Saving',
      message: 'You have extra funds available. Consider starting a savings plan.',
      severity: 'info',
      action: {
        text: 'Start Saving',
        href: '/savings'
      },
      createdAt: now
    });
  }

  // Check for premium upgrade
  if (!userData.premiumStatus && userData.balance > 10000) {
    insights.push({
      id: 'premium-upgrade',
      type: 'premium',
      title: 'Upgrade to Premium',
      message: 'Upgrade to Premium for lower fees and exclusive benefits!',
      severity: 'info',
      action: {
        text: 'Upgrade Now',
        href: '/premium'
      },
      createdAt: now
    });
  }

  // Check for spending patterns
  const spendingByCategory = userData.transactions
    .filter(tx => tx.direction === 'outgoing')
    .reduce((acc, tx) => {
      const category = tx.category || 'other';
      acc[category] = (acc[category] || 0) + tx.amount;
      return acc;
    }, {} as Record<string, number>);

  const totalSpent = Object.values(spendingByCategory).reduce((sum, amount) => sum + amount, 0);
  
  if (totalSpent > 0) {
    const highestSpendCategory = Object.entries(spendingByCategory)
      .sort((a, b) => b[1] - a[1])[0];
    
    if (highestSpendCategory) {
      const [category, amount] = highestSpendCategory;
      const percentage = Math.round((amount / totalSpent) * 100);
      
      if (percentage > 50) {
        insights.push({
          id: 'spending-pattern',
          type: 'spending',
          title: 'Spending Alert',
          message: `${percentage}% of your spending is on ${category}. Consider diversifying your expenses.`,
          severity: 'info',
          action: {
            text: 'View Budget',
            href: '/budget'
          },
          createdAt: now
        });
      }
    }
  }

  return insights;
};

// Analyze spending patterns
export const analyzeSpendingPatterns = (transactions: Array<{
  direction: string;
  amount: number;
  category?: string;
}>): SpendingPattern[] => {
  const spending = transactions
    .filter(tx => tx.direction === 'outgoing')
    .reduce((acc, tx) => {
      const category = tx.category || 'other';
      if (!acc[category]) {
        acc[category] = 0;
      }
      acc[category] += tx.amount;
      return acc;
    }, {} as Record<string, number>);

  const total = Object.values(spending).reduce((sum, amount) => sum + amount, 0);
  
  return Object.entries(spending).map(([category, amount]) => ({
    category,
    amount,
    percentage: (amount / total) * 100,
    trend: 'stable', // This would be calculated based on historical data
    changePercent: 0 // This would be calculated based on historical data
  }));
};

// Calculate financial health score
export const calculateFinancialHealthScore = (userData: {
  balance: number;
  savingsBalance: number;
  monthlyIncome: number;
  monthlyExpenses: number;
  debtAmount: number;
  goals: FinancialGoal[];
}) => {
  // Calculate basic metrics
  const emergencyFundMonths = userData.savingsBalance / (userData.monthlyExpenses || 1);
  const savingsRate = (userData.monthlyIncome > 0) 
    ? ((userData.monthlyIncome - userData.monthlyExpenses) / userData.monthlyIncome) * 100 
    : 0;
  const debtToIncome = (userData.monthlyIncome > 0)
    ? (userData.debtAmount / userData.monthlyIncome) * 100
    : 0;
  
  // Calculate goal progress
  const activeGoals = userData.goals.filter(g => g.isActive);
  const goalProgress = activeGoals.length > 0
    ? activeGoals.reduce((sum, goal) => sum + (goal.currentAmount / goal.targetAmount), 0) / activeGoals.length
    : 0;

  // Calculate score (0-100)
  let score = 0;
  score += Math.min(emergencyFundMonths * 10, 30); // Max 30 points
  score += Math.min(savingsRate * 0.5, 20); // Max 20 points
  score += Math.max(0, 20 - (debtToIncome * 0.2)); // Max 20 points, decreases with more debt
  score += goalProgress * 30; // Max 30 points

  // Determine grade
  let grade: 'A' | 'B' | 'C' | 'D' | 'F';
  if (score >= 85) grade = 'A';
  else if (score >= 70) grade = 'B';
  else if (score >= 55) grade = 'C';
  else if (score >= 40) grade = 'D';
  else grade = 'F';

  // Generate recommendations
  const recommendations: string[] = [];
  if (emergencyFundMonths < 3) {
    recommendations.push('Build an emergency fund of at least 3 months of expenses');
  }
  if (savingsRate < 0.2) {
    recommendations.push('Aim to save at least 20% of your income');
  }
  if (debtToIncome > 0.35) {
    recommendations.push('Consider paying down high-interest debt');
  }
  if (activeGoals.length === 0) {
    recommendations.push('Set financial goals to stay on track');
  }

  return {
    score: Math.round(score),
    grade,
    recommendations,
    breakdown: {
      emergencyFund: emergencyFundMonths,
      savingsRate: savingsRate,
      debtRatio: debtToIncome,
      goalProgress: goalProgress * 100
    }
  };
};

// Dashboard widget management
export const getDefaultDashboardLayout = (): DashboardWidget[] => {
  return [
    {
      id: 'balance',
      type: 'balance',
      title: 'Account Balance',
      data: {},
      position: { x: 0, y: 0, w: 2, h: 2 },
      isVisible: true,
      isCustomizable: false,
      lastUpdated: new Date()
    },
    {
      id: 'quick_actions',
      type: 'quick_actions',
      title: 'Quick Actions',
      data: {},
      position: { x: 2, y: 0, w: 2, h: 2 },
      isVisible: true,
      isCustomizable: true,
      lastUpdated: new Date()
    },
    {
      id: 'transactions',
      type: 'transactions',
      title: 'Recent Transactions',
      data: { limit: 5 },
      position: { x: 0, y: 2, w: 4, h: 3 },
      isVisible: true,
      isCustomizable: true,
      lastUpdated: new Date()
    },
    {
      id: 'savings',
      type: 'savings',
      title: 'Savings',
      data: {},
      position: { x: 0, y: 5, w: 2, h: 2 },
      isVisible: true,
      isCustomizable: true,
      lastUpdated: new Date()
    },
    {
      id: 'insights',
      type: 'insights',
      title: 'Financial Insights',
      data: { limit: 3 },
      position: { x: 2, y: 5, w: 2, h: 2 },
      isVisible: true,
      isCustomizable: true,
      lastUpdated: new Date()
    }
  ];
};

export const updateDashboardLayout = async (userId: string, layout: DashboardWidget[]): Promise<void> => {
  try {
    const { error } = await supabase
      .from('user_dashboard_layouts')
      .upsert(
        { user_id: userId, layout },
        { onConflict: 'user_id' }
      );

    if (error) throw error;
  } catch (error) {
    console.error('Error updating dashboard layout:', error);
    throw error;
  }
};

export const getDashboardLayout = async (userId: string): Promise<DashboardWidget[]> => {
  try {
    const { data, error } = await supabase
      .from('user_dashboard_layouts')
      .select('layout')
      .eq('user_id', userId)
      .single();

    if (error) throw error;
    return data?.layout || getDefaultDashboardLayout();
  } catch (error) {
    console.error('Error fetching dashboard layout:', error);
    return getDefaultDashboardLayout();
  }
};
