import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Building2, DollarSign, FileText, Send } from 'lucide-react';
import { useBusinessContext } from '../../contexts/BusinessContext';
import { formatBusinessCurrency, getTierConfig } from '../../utils/businessUtils';
import toast from 'react-hot-toast';

const B2BTransfer: React.FC = () => {
  const navigate = useNavigate();
  const { businessProfile, businessTier, sendB2BTransfer } = useBusinessContext();
  const [loading, setLoading] = useState(false);

  const [recipientBusinessId, setRecipientBusinessId] = useState('');
  const [amount, setAmount] = useState<number>(0);
  const [description, setDescription] = useState('');
  const [reference, setReference] = useState('');

  const tierConfig = getTierConfig(businessTier);
  const feeRate = tierConfig.b2bFeeRate;
  const fee = businessTier === 'vip' ? 0 : amount * (feeRate / 100) + 10;
  const total = amount + fee;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!recipientBusinessId || !amount) {
      toast.error('Please fill in all required fields');
      return;
    }

    if (amount <= 0) {
      toast.error('Amount must be greater than 0');
      return;
    }

    if ((businessProfile?.balance || 0) < total) {
      toast.error('Insufficient balance');
      return;
    }

    setLoading(true);
    try {
      await sendB2BTransfer({
        recipientBusinessId,
        amount,
        fee,
        description: description || undefined,
        reference: reference || undefined,
      });

      toast.success('Transfer sent successfully!');
      navigate('/business/transactions');
    } catch (error) {
      console.error('Error sending B2B transfer:', error);
      toast.error('Failed to send transfer');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex items-center space-x-4 mb-8">
        <button
          onClick={() => navigate('/business/dashboard')}
          className="p-2 hover:bg-slate-100 rounded-lg transition-colors"
        >
          <ArrowLeft className="w-5 h-5 text-slate-600" />
        </button>
        <div>
          <h1 className="text-3xl font-bold text-slate-900">B2B Transfer</h1>
          <p className="text-slate-600 mt-1">Send money to another business</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
          <h2 className="text-lg font-bold text-slate-900 mb-4">Transfer Details</h2>

          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Recipient Business ID <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <Building2 className="h-5 w-5 text-slate-400" />
                </div>
                <input
                  type="text"
                  value={recipientBusinessId}
                  onChange={(e) => setRecipientBusinessId(e.target.value.toUpperCase())}
                  className="block w-full pl-10 pr-3 py-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="PH123456"
                  required
                />
              </div>
              <p className="mt-1 text-xs text-slate-500">Enter the PhantomPay Business ID</p>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Amount (KES) <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <DollarSign className="h-5 w-5 text-slate-400" />
                </div>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(parseFloat(e.target.value) || 0)}
                  className="block w-full pl-10 pr-3 py-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="0.00"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Reference Number
              </label>
              <input
                type="text"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                className="block w-full px-3 py-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                placeholder="e.g., Invoice #123"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Description
              </label>
              <div className="relative">
                <div className="absolute top-3 left-3 pointer-events-none">
                  <FileText className="h-5 w-5 text-slate-400" />
                </div>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="block w-full pl-10 pr-3 py-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="Purpose of transfer..."
                />
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
          <h2 className="text-lg font-bold text-slate-900 mb-4">Fee Summary</h2>

          <div className="space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-600">Transfer Amount</span>
              <span className="font-semibold text-slate-900">{formatBusinessCurrency(amount)}</span>
            </div>

            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-600">Transfer Fee ({feeRate}%)</span>
              <span className="font-semibold text-slate-900">
                {businessTier === 'vip' ? (
                  <span className="text-green-600">FREE</span>
                ) : (
                  formatBusinessCurrency(fee)
                )}
              </span>
            </div>

            <div className="flex items-center justify-between text-lg pt-3 border-t border-slate-200">
              <span className="font-bold text-slate-900">Total Debit</span>
              <span className="font-bold text-blue-600">{formatBusinessCurrency(total)}</span>
            </div>

            {businessTier === 'vip' && (
              <div className="bg-green-50 border border-green-200 rounded-lg p-3">
                <p className="text-xs text-green-700 font-medium">
                  🎉 VIP Benefit: Free B2B transfers
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end space-x-4">
          <button
            type="button"
            onClick={() => navigate('/business/dashboard')}
            className="px-6 py-3 border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 font-semibold"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={loading}
            className="flex items-center space-x-2 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed font-semibold"
          >
            <Send className="w-4 h-4" />
            <span>{loading ? 'Sending...' : 'Send Transfer'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};

export default B2BTransfer;
