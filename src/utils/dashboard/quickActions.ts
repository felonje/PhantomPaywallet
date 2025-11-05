import { supabase } from '../../lib/supabase';
import { QuickAction } from './types';

const DEFAULT_ACTIONS: QuickAction[] = [
  {
    id: 'transfer',
    name: 'Transfer',
    href: '/transfer',
    icon: 'Send',
    color: 'from-blue-500 to-blue-600',
    description: 'Send money',
    isEnabled: true,
    frequency: 0.8,
    category: 'transfer',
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
    category: 'deposit',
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
    category: 'withdraw',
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
    category: 'savings',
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
    category: 'airtime',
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
    category: 'data',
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
    category: 'transfer',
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
    category: 'premium',
  },
];

export const getPersonalizedQuickActions = async (userId: string): Promise<QuickAction[]> => {
  if (!userId) {
    console.error('User ID is required');
    return [];
  }

  try {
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

    if (!userActions?.length) {
      return [...DEFAULT_ACTIONS]
        .sort((a, b) => b.frequency - a.frequency)
        .slice(0, 6);
    }

    const actionMap = new Map<string, QuickAction>();
    DEFAULT_ACTIONS.forEach(action => {
      actionMap.set(action.id, { ...action });
    });

    userActions.forEach(({ action_type, count }) => {
      const normalizedFrequency = Math.min(count / 100, 1);
      const action = actionMap.get(action_type);
      if (action) {
        action.frequency = normalizedFrequency;
        action.lastUsed = new Date();
      }
    });

    return Array.from(actionMap.values())
      .sort((a, b) => b.frequency - a.frequency)
      .slice(0, 6);
  } catch (error) {
    console.error('Error in getPersonalizedQuickActions:', error);
    return [...DEFAULT_ACTIONS]
      .sort((a, b) => b.frequency - a.frequency)
      .slice(0, 6);
  }
};
