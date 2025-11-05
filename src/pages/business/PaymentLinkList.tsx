import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Search, Link as LinkIcon, Copy, QrCode, TrendingUp, DollarSign, Eye, MoreVertical } from 'lucide-react';
import { useBusinessContext } from '../../contexts/BusinessContext';
import { PaymentLink } from '../../types/business';
import { 
  generatePaymentLinkUrl, 
  isLinkExpired, 
  getLinkStatusColor,
  getLinkStats 
} from '../../utils/paymentLinkUtils';
import { formatBusinessCurrency } from '../../utils/businessUtils';
import toast from 'react-hot-toast';

const PaymentLinkList: React.FC = () => {
  const navigate = useNavigate();
  const { paymentLinks, getPaymentLinks, loading } = useBusinessContext();
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    getPaymentLinks();
  }, []);

  const filteredLinks = paymentLinks.filter(link =>
    link.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
    link.linkId.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const stats = getLinkStats(paymentLinks);

  const copyToClipboard = (linkId: string) => {
    const url = generatePaymentLinkUrl(linkId);
    navigator.clipboard.writeText(url);
    toast.success('Link copied to clipboard!');
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 mb-2">Payment Links</h1>
          <p className="text-slate-600">Create and manage payment links</p>
        </div>
        
        <button
          onClick={() => navigate('/business/payment-links/create')}
          className="mt-4 md:mt-0 flex items-center space-x-2 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-semibold"
        >
          <Plus className="w-5 h-5" />
          <span>Create Link</span>
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-slate-600">Active Links</span>
            <LinkIcon className="w-5 h-5 text-blue-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900">{stats.active}</div>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-slate-600">Total Collected</span>
            <DollarSign className="w-5 h-5 text-green-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900">{formatBusinessCurrency(stats.totalCollected)}</div>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-slate-600">Total Payments</span>
            <TrendingUp className="w-5 h-5 text-purple-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900">{stats.totalPayments}</div>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-slate-600">Avg Payment</span>
            <DollarSign className="w-5 h-5 text-orange-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900">{formatBusinessCurrency(stats.avgPayment)}</div>
        </div>
      </div>

      {/* Search */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 mb-6">
        <div className="relative">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            <Search className="h-5 w-5 text-slate-400" />
          </div>
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="block w-full pl-10 pr-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            placeholder="Search payment links..."
          />
        </div>
      </div>

      {/* Links Grid */}
      {filteredLinks.length === 0 ? (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-12 text-center">
          <LinkIcon className="w-16 h-16 text-slate-300 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-slate-900 mb-2">No payment links found</h3>
          <p className="text-slate-600 mb-6">Create your first payment link to start collecting payments</p>
          <button
            onClick={() => navigate('/business/payment-links/create')}
            className="inline-flex items-center space-x-2 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-semibold"
          >
            <Plus className="w-5 h-5" />
            <span>Create Payment Link</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredLinks.map((link) => {
            const statusColors = getLinkStatusColor(link);
            const isExpired = isLinkExpired(link);
            const url = generatePaymentLinkUrl(link.linkId);

            return (
              <div key={link.id} className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 hover:shadow-md transition-shadow">
                <div className="flex items-start justify-between mb-4">
                  <div className="flex-1">
                    <h3 className="text-lg font-bold text-slate-900 mb-1">{link.title}</h3>
                    {link.description && (
                      <p className="text-sm text-slate-600">{link.description}</p>
                    )}
                  </div>
                  <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-medium ${statusColors.bg} ${statusColors.text} border ${statusColors.border}`}>
                    {isExpired ? 'Expired' : link.status}
                  </span>
                </div>

                <div className="space-y-3 mb-4">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-600">Amount</span>
                    <span className="font-semibold text-slate-900">
                      {link.allowCustomAmount ? 'Flexible' : formatBusinessCurrency(link.amount || 0)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-600">Collected</span>
                    <span className="font-semibold text-green-600">{formatBusinessCurrency(link.totalCollected)}</span>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-600">Payments</span>
                    <span className="font-semibold text-slate-900">{link.paymentCount}</span>
                  </div>
                </div>

                <div className="border-t border-slate-200 pt-4 space-y-2">
                  <div className="flex items-center space-x-2">
                    <input
                      type="text"
                      value={url}
                      readOnly
                      className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono"
                    />
                    <button
                      onClick={() => copyToClipboard(link.linkId)}
                      className="p-2 hover:bg-blue-50 rounded-lg text-blue-600"
                      title="Copy link"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex items-center space-x-2">
                    <button className="flex-1 px-4 py-2 bg-slate-100 hover:bg-slate-200 rounded-lg text-sm font-medium flex items-center justify-center space-x-2">
                      <QrCode className="w-4 h-4" />
                      <span>QR</span>
                    </button>
                    <button className="flex-1 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium flex items-center justify-center space-x-2">
                      <Eye className="w-4 h-4" />
                      <span>View</span>
                    </button>
                    <button className="p-2 hover:bg-slate-100 rounded-lg">
                      <MoreVertical className="w-4 h-4 text-slate-600" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default PaymentLinkList;
