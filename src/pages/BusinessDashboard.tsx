import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  Users,
  FileText,
  ShoppingBag,
  ArrowUpRight,
  ArrowDownRight,
  Calendar,
  RefreshCw,
  QrCode,
  Link as LinkIcon,
  Crown,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useBusinessContext } from '../contexts/BusinessContext';
import { formatBusinessCurrency, calculateGrowth, getTierConfig } from '../utils/businessUtils';

const BusinessDashboard: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const {
    businessProfile,
    businessTier,
    dashboardData,
    refreshDashboard,
    loading,
  } = useBusinessContext();

  const [refreshing, setRefreshing] = useState(false);
  const [period, setPeriod] = useState<'today' | 'week' | 'month'>('today');

  useEffect(() => {
    if (user?.accountType === 'business') {
      refreshDashboard();
    }
  }, [user]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await refreshDashboard();
    setRefreshing(false);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (!businessProfile) {
    return (
      <div className="max-w-2xl mx-auto mt-12 text-center">
        <div className="bg-white rounded-2xl shadow-lg p-8">
          <ShoppingBag className="w-16 h-16 text-blue-600 mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-slate-900 mb-2">
            Complete Your Business Profile
          </h2>
          <p className="text-slate-600 mb-6">
            Set up your business profile to start accepting payments and managing your business finances.
          </p>
          <button
            onClick={() => navigate('/business/setup')}
            className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-semibold"
          >
            Setup Business Profile
          </button>
        </div>
      </div>
    );
  }

  const tierConfig = getTierConfig(businessTier);
  const revenue = period === 'today' ? dashboardData?.todayRevenue || 0 :
                  period === 'week' ? dashboardData?.weekRevenue || 0 :
                  dashboardData?.monthRevenue || 0;

  // Calculate previous period revenue for real growth calculation
  const [previousRevenue, setPreviousRevenue] = React.useState(0);
  
  React.useEffect(() => {
    const calculatePreviousRevenue = async () => {
      if (!businessProfile?.businessId) return;
      
      const now = new Date();
      let startDate: Date;
      let endDate: Date;
      
      // Calculate date ranges for previous period
      if (period === 'today') {
        const yesterday = new Date(now);
        yesterday.setDate(yesterday.getDate() - 1);
        startDate = new Date(yesterday.getFullYear(), yesterday.getMonth(), yesterday.getDate());
        endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      } else if (period === 'week') {
        endDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        startDate = new Date(endDate.getTime() - 7 * 24 * 60 * 60 * 1000);
      } else {
        const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        startDate = lastMonth;
        endDate = new Date(now.getFullYear(), now.getMonth(), 1);
      }
      
      // Fetch previous period transactions
      try {
        const prevTransactions = await getBusinessTransactions(100);
        const prevRevenue = prevTransactions
          .filter(t => {
            const txDate = new Date(t.timestamp);
            return txDate >= startDate && txDate < endDate && t.type.includes('received');
          })
          .reduce((sum, t) => sum + t.amount, 0);
        
        setPreviousRevenue(prevRevenue);
      } catch (error) {
        console.error('Error calculating previous revenue:', error);
      }
    };
    
    calculatePreviousRevenue();
  }, [period, businessProfile?.businessId]);
  
  const revenueGrowth = calculateGrowth(revenue, previousRevenue);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 mb-2">
            {businessProfile.businessName}
          </h1>
          <p className="text-slate-600">Business ID: {businessProfile.businessId}</p>
        </div>
        
        <div className="flex items-center space-x-3 mt-4 md:mt-0">
          {/* Tier Badge */}
          <div className={`flex items-center space-x-2 px-4 py-2 rounded-lg ${
            businessTier === 'vip' ? 'bg-purple-100 text-purple-700' :
            businessTier === 'plus' ? 'bg-blue-100 text-blue-700' :
            'bg-slate-100 text-slate-700'
          }`}>
            <Crown className="w-4 h-4" />
            <span className="font-semibold uppercase text-sm">{businessTier}</span>
          </div>

          <button
            onClick={handleRefresh}
            disabled={refreshing}
            className="flex items-center space-x-2 px-4 py-2 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            <span className="text-sm font-medium">Refresh</span>
          </button>
        </div>
      </div>

      {/* Period Selector */}
      <div className="flex items-center space-x-2 mb-6">
        <Calendar className="w-5 h-5 text-slate-600" />
        <div className="flex bg-slate-100 rounded-lg p-1">
          {(['today', 'week', 'month'] as const).map((p) => (
            <button
              key={p}
              onClick={() => setPeriod(p)}
              className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                period === p
                  ? 'bg-white text-blue-600 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {p === 'today' ? 'Today' : p === 'week' ? 'This Week' : 'This Month'}
            </button>
          ))}
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        {/* Balance */}
        <div className="bg-gradient-to-br from-blue-500 to-blue-600 rounded-2xl p-6 text-white">
          <div className="flex items-center justify-between mb-4">
            <div className="p-2 bg-white/20 rounded-lg">
              <DollarSign className="w-6 h-6" />
            </div>
          </div>
          <div className="mb-1 text-blue-100 text-sm font-medium">Available Balance</div>
          <div className="text-3xl font-bold">{formatBusinessCurrency(dashboardData?.balance || 0)}</div>
        </div>

        {/* Revenue */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="p-2 bg-green-100 rounded-lg">
              <TrendingUp className="w-6 h-6 text-green-600" />
            </div>
            {revenueGrowth > 0 && (
              <div className="flex items-center text-green-600 text-sm font-semibold">
                <ArrowUpRight className="w-4 h-4" />
                <span>{revenueGrowth.toFixed(1)}%</span>
              </div>
            )}
          </div>
          <div className="mb-1 text-slate-600 text-sm font-medium">Revenue</div>
          <div className="text-2xl font-bold text-slate-900">{formatBusinessCurrency(revenue)}</div>
        </div>

        {/* Transactions */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="p-2 bg-purple-100 rounded-lg">
              <ShoppingBag className="w-6 h-6 text-purple-600" />
            </div>
          </div>
          <div className="mb-1 text-slate-600 text-sm font-medium">Transactions</div>
          <div className="text-2xl font-bold text-slate-900">
            {dashboardData?.recentTransactions.length || 0}
          </div>
        </div>

        {/* Pending Invoices */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="p-2 bg-orange-100 rounded-lg">
              <FileText className="w-6 h-6 text-orange-600" />
            </div>
          </div>
          <div className="mb-1 text-slate-600 text-sm font-medium">Pending Invoices</div>
          <div className="text-2xl font-bold text-slate-900">
            {dashboardData?.pendingInvoices || 0}
          </div>
          <div className="text-sm text-slate-500 mt-1">
            {formatBusinessCurrency(dashboardData?.pendingInvoicesValue || 0)}
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 mb-8">
        <h2 className="text-lg font-bold text-slate-900 mb-4">Quick Actions</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <button
            onClick={() => navigate('/business/invoices/create')}
            className="flex flex-col items-center p-4 rounded-xl hover:bg-slate-50 transition-colors border border-slate-200"
          >
            <div className="p-3 bg-blue-100 rounded-lg mb-3">
              <FileText className="w-6 h-6 text-blue-600" />
            </div>
            <span className="text-sm font-medium text-slate-900">Create Invoice</span>
          </button>

          <button
            onClick={() => navigate('/business/payment-links/create')}
            className="flex flex-col items-center p-4 rounded-xl hover:bg-slate-50 transition-colors border border-slate-200"
          >
            <div className="p-3 bg-green-100 rounded-lg mb-3">
              <LinkIcon className="w-6 h-6 text-green-600" />
            </div>
            <span className="text-sm font-medium text-slate-900">Payment Link</span>
          </button>

          <button
            onClick={() => navigate('/business/qr-codes')}
            className="flex flex-col items-center p-4 rounded-xl hover:bg-slate-50 transition-colors border border-slate-200"
          >
            <div className="p-3 bg-purple-100 rounded-lg mb-3">
              <QrCode className="w-6 h-6 text-purple-600" />
            </div>
            <span className="text-sm font-medium text-slate-900">QR Codes</span>
          </button>

          <button
            onClick={() => navigate('/business/team')}
            className="flex flex-col items-center p-4 rounded-xl hover:bg-slate-50 transition-colors border border-slate-200"
          >
            <div className="p-3 bg-orange-100 rounded-lg mb-3">
              <Users className="w-6 h-6 text-orange-600" />
            </div>
            <span className="text-sm font-medium text-slate-900">Team</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Recent Transactions */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-lg font-bold text-slate-900">Recent Transactions</h2>
            <button
              onClick={() => navigate('/business/transactions')}
              className="text-sm text-blue-600 hover:text-blue-700 font-medium"
            >
              View All
            </button>
          </div>

          <div className="space-y-4">
            {dashboardData?.recentTransactions.slice(0, 5).map((transaction) => (
              <div key={transaction.id} className="flex items-center justify-between py-3 border-b border-slate-100 last:border-0">
                <div className="flex items-center space-x-3">
                  <div className={`p-2 rounded-lg ${
                    transaction.type.includes('received') ? 'bg-green-100' : 'bg-slate-100'
                  }`}>
                    {transaction.type.includes('received') ? (
                      <ArrowDownRight className="w-4 h-4 text-green-600" />
                    ) : (
                      <ArrowUpRight className="w-4 h-4 text-slate-600" />
                    )}
                  </div>
                  <div>
                    <div className="font-medium text-slate-900 text-sm">
                      {transaction.description}
                    </div>
                    <div className="text-xs text-slate-500">
                      {new Date(transaction.timestamp).toLocaleDateString()}
                    </div>
                  </div>
                </div>
                <div className={`font-semibold ${
                  transaction.type.includes('received') ? 'text-green-600' : 'text-slate-900'
                }`}>
                  {transaction.type.includes('received') ? '+' : '-'}
                  {formatBusinessCurrency(transaction.amount)}
                </div>
              </div>
            ))}

            {(!dashboardData?.recentTransactions || dashboardData.recentTransactions.length === 0) && (
              <div className="text-center py-8 text-slate-500">
                <ShoppingBag className="w-12 h-12 mx-auto mb-3 opacity-50" />
                <p className="text-sm">No transactions yet</p>
              </div>
            )}
          </div>
        </div>

        {/* Top Customers */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-lg font-bold text-slate-900">Top Customers</h2>
            <button
              onClick={() => navigate('/business/customers')}
              className="text-sm text-blue-600 hover:text-blue-700 font-medium"
            >
              View All
            </button>
          </div>

          <div className="space-y-4">
            {dashboardData?.topCustomers?.slice(0, 5).map((customer, index) => (
              <div key={customer.customerId} className="flex items-center justify-between py-3 border-b border-slate-100 last:border-0">
                <div className="flex items-center space-x-3">
                  <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-purple-500 rounded-full flex items-center justify-center text-white font-semibold">
                    {customer.customerName.charAt(0)}
                  </div>
                  <div>
                    <div className="font-medium text-slate-900 text-sm">
                      {customer.customerName}
                    </div>
                    <div className="text-xs text-slate-500">
                      {customer.transactionCount} transactions
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-semibold text-slate-900">
                    {formatBusinessCurrency(customer.totalPaid)}
                  </div>
                  <div className="text-xs text-slate-500">
                    #{index + 1}
                  </div>
                </div>
              </div>
            ))}

            {(!dashboardData?.topCustomers || dashboardData.topCustomers.length === 0) && (
              <div className="text-center py-8 text-slate-500">
                <Users className="w-12 h-12 mx-auto mb-3 opacity-50" />
                <p className="text-sm">No customer data yet</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Upgrade CTA (for basic tier) */}
      {businessTier === 'basic' && (
        <div className="mt-8 bg-gradient-to-r from-blue-600 to-purple-600 rounded-2xl p-6 text-white">
          <div className="flex flex-col md:flex-row items-center justify-between">
            <div className="mb-4 md:mb-0">
              <h3 className="text-xl font-bold mb-2">Unlock Premium Features</h3>
              <p className="text-blue-100">
                Upgrade to Business Plus or VIP for lower fees, advanced analytics, and more
              </p>
            </div>
            <button
              onClick={() => navigate('/business/upgrade')}
              className="px-6 py-3 bg-white text-blue-600 rounded-lg hover:bg-blue-50 font-semibold whitespace-nowrap"
            >
              View Plans
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default BusinessDashboard;
