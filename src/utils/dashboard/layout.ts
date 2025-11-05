import { supabase } from '../../lib/supabase';
import { DashboardWidget } from './types';

const DEFAULT_LAYOUT: DashboardWidget[] = [
  {
    id: 'balance',
    type: 'balance',
    title: 'Account Balance',
    data: {},
    position: { x: 0, y: 0, w: 2, h: 2 },
    isVisible: true,
    isCustomizable: true,
    lastUpdated: new Date(),
  },
  {
    id: 'transactions',
    type: 'transactions',
    title: 'Recent Transactions',
    data: { limit: 5 },
    position: { x: 2, y: 0, w: 2, h: 3 },
    isVisible: true,
    isCustomizable: true,
    lastUpdated: new Date(),
  },
  {
    id: 'savings',
    type: 'savings',
    title: 'Savings',
    data: {},
    position: { x: 4, y: 0, w: 2, h: 2 },
    isVisible: true,
    isCustomizable: true,
    lastUpdated: new Date(),
  },
  {
    id: 'quick_actions',
    type: 'quick_actions',
    title: 'Quick Actions',
    data: {},
    position: { x: 0, y: 2, w: 3, h: 2 },
    isVisible: true,
    isCustomizable: false,
    lastUpdated: new Date(),
  },
  {
    id: 'insights',
    type: 'insights',
    title: 'Insights',
    data: { limit: 3 },
    position: { x: 3, y: 2, w: 3, h: 2 },
    isVisible: true,
    isCustomizable: true,
    lastUpdated: new Date(),
  },
];

export const getDefaultDashboardLayout = (): DashboardWidget[] => {
  return JSON.parse(JSON.stringify(DEFAULT_LAYOUT));
};

export const getDashboardLayout = async (userId: string): Promise<DashboardWidget[]> => {
  if (!userId) {
    return getDefaultDashboardLayout();
  }

  try {
    const { data, error } = await supabase
      .from('user_dashboard_layouts')
      .select('layout')
      .eq('user_id', userId)
      .single();

    if (error || !data) {
      return getDefaultDashboardLayout();
    }

    // Ensure the layout has all required fields
    const layout = data.layout.map((widget: Partial<DashboardWidget>) => ({
      ...getDefaultDashboardLayout().find((w) => w.id === widget.id) || {},
      ...widget,
      lastUpdated: new Date(widget.lastUpdated || new Date().toISOString()),
    }));

    return layout;
  } catch (error) {
    console.error('Error fetching dashboard layout:', error);
    return getDefaultDashboardLayout();
  }
};

export const updateDashboardLayout = async (
  userId: string,
  layout: DashboardWidget[]
): Promise<void> => {
  if (!userId) {
    throw new Error('User ID is required');
  }

  try {
    const { error } = await supabase
      .from('user_dashboard_layouts')
      .upsert(
        {
          user_id: userId,
          layout: layout.map(widget => ({
            ...widget,
            lastUpdated: new Date().toISOString(),
          })),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      );

    if (error) {
      throw error;
    }
  } catch (error) {
    console.error('Error updating dashboard layout:', error);
    throw error;
  }
};
