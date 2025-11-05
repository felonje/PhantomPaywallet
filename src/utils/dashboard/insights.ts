import { DashboardInsight, FinancialGoal } from './types';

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
  if (userData.savingsBalance < userData.balance * 0.1) {
    insights.push({
      id: 'savings-opportunity',
      type: 'savings',
      title: 'Boost Your Savings',
      message: 'Consider moving some funds to your savings to earn interest.',
      severity: 'info',
      action: {
        text: 'Add to Savings',
        href: '/savings'
      },
      createdAt: now
    });
  }

  // Check for premium upgrade
  if (!userData.premiumStatus && userData.balance > 5000) {
    insights.push({
      id: 'premium-upgrade',
      type: 'premium',
      title: 'Upgrade to Premium',
      message: 'Unlock premium features and higher interest rates on your savings!',
      severity: 'info',
      action: {
        text: 'Learn More',
        href: '/premium'
      },
      createdAt: now
    });
  }

  // Check for upcoming financial goals
  const upcomingGoals = userData.goals
    .filter(goal => goal.isActive && new Date(goal.targetDate) > now)
    .sort((a, b) => new Date(a.targetDate).getTime() - new Date(b.targetDate).getTime());

  if (upcomingGoals.length > 0) {
    const nextGoal = upcomingGoals[0];
    const daysToGoal = Math.ceil((new Date(nextGoal.targetDate).getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    
    insights.push({
      id: `goal-${nextGoal.id}`,
      type: 'goals',
      title: 'Upcoming Goal',
      message: `Your goal "${nextGoal.title}" is due in ${daysToGoal} days.`,
      severity: 'info',
      action: {
        text: 'View Goals',
        href: '/goals'
      },
      createdAt: now
    });
  }

  return insights;
};

export const analyzeSpendingPatterns = (transactions: Array<{
  direction: string;
  amount: number;
  category?: string;
}>) => {
  const spendingByCategory = new Map<string, number>();
  let totalSpent = 0;

  transactions
    .filter(tx => tx.direction === 'outgoing')
    .forEach(tx => {
      const category = tx.category || 'uncategorized';
      const current = spendingByCategory.get(category) || 0;
      spendingByCategory.set(category, current + tx.amount);
      totalSpent += tx.amount;
    });

  const patterns = Array.from(spendingByCategory.entries()).map(([category, amount]) => ({
    category,
    amount,
    percentage: (amount / totalSpent) * 100 || 0,
    trend: 'stable' as const,
    changePercent: 0
  }));

  return patterns;
};

export const calculateFinancialHealthScore = (userData: {
  balance: number;
  savingsBalance: number;
  monthlyIncome: number;
  monthlyExpenses: number;
  debtAmount: number;
  goals: FinancialGoal[];
}) => {
  const { balance, savingsBalance, monthlyIncome, monthlyExpenses, debtAmount, goals } = userData;
  
  // Calculate basic metrics
  const savingsRate = monthlyIncome > 0 ? (savingsBalance / monthlyIncome) * 100 : 0;
  const debtToIncomeRatio = monthlyIncome > 0 ? (debtAmount / monthlyIncome) * 100 : 0;
  const expenseRatio = monthlyIncome > 0 ? (monthlyExpenses / monthlyIncome) * 100 : 0;
  const emergencyFundRatio = monthlyExpenses > 0 ? (savingsBalance / monthlyExpenses) : 0;
  
  // Calculate goal progress
  const totalGoalAmount = goals.reduce((sum, goal) => sum + goal.targetAmount, 0);
  const totalSavedForGoals = goals.reduce((sum, goal) => sum + goal.currentAmount, 0);
  const goalProgress = totalGoalAmount > 0 ? (totalSavedForGoals / totalGoalAmount) * 100 : 0;
  
  // Score components (0-100 scale)
  const scoreComponents = {
    savingsRate: Math.min(savingsRate * 2, 20), // Max 20 points
    debtToIncome: Math.max(0, 20 - (debtToIncomeRatio / 5)), // Lower is better, max 20 points
    expenseRatio: Math.max(0, 20 - (expenseRatio / 5)), // Lower is better, max 20 points
    emergencyFund: Math.min(emergencyFundRatio * 10, 20), // Max 20 points (2 months = 20 points)
    goalProgress: Math.min(goalProgress / 5, 20) // Max 20 points (100% progress = 20 points)
  };
  
  // Calculate total score (0-100)
  const totalScore = Object.values(scoreComponents).reduce((sum, score) => sum + score, 0);
  
  // Determine score category
  let healthStatus: 'excellent' | 'good' | 'fair' | 'needs_improvement' | 'poor';
  if (totalScore >= 80) healthStatus = 'excellent';
  else if (totalScore >= 65) healthStatus = 'good';
  else if (totalScore >= 50) healthStatus = 'fair';
  else if (totalScore >= 30) healthStatus = 'needs_improvement';
  else healthStatus = 'poor';
  
  return {
    score: Math.round(totalScore),
    healthStatus,
    components: scoreComponents,
    lastUpdated: new Date()
  };
};
