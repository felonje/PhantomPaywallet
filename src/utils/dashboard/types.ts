// Dashboard Types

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
