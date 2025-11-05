/**
 * B2P Payment Component
 * Allows businesses to send money to personal accounts (payroll, refunds, payouts)
 */

import React, { useState } from 'react';
import { UserPlus, Search, AlertCircle, Users, DollarSign } from 'lucide-react';
import { useWallet } from '../contexts/WalletContext';
import { processB2PTransfer, processBulkB2PTransfer } from '../utils/businessTransfers';
import toast from 'react-hot-toast';

interface Recipient {
  id: string;
  name: string;
  identifier: string; // VAN, phone, or uid
  identifierType: 'van' | 'phone' | 'uid';
  amount: number;
  description: string;
}

const B2PPayment: React.FC = () => {
  const { user, balance } = useWallet();
  const [mode, setMode] = useState<'single' | 'bulk'>('single');
  const [transferType, setTransferType] = useState<'payroll' | 'refund' | 'payout' | 'other'>('payout');
  
  // Single transfer
  const [recipientId, setRecipientId] = useState('');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  
  // Bulk transfer
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('en-KE', {
      style: 'currency',
      currency: 'KES',
      minimumFractionDigits: 0
    }).format(value);
  };

  const detectIdentifierType = (id: string): 'van' | 'phone' | 'uid' => {
    if (id.startsWith('PP')) return 'van';
    if (/^\d{10}$/.test(id)) return 'phone';
    return 'uid';
  };

  const handleSingleTransfer = async () => {
    if (!user || !recipientId.trim() || !amount) {
      setError('Please fill all fields');
      return;
    }

    const amountNum = parseFloat(amount);
    if (isNaN(amountNum) || amountNum <= 0) {
      setError('Invalid amount');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const idType = detectIdentifierType(recipientId);
      
      const result = await processB2PTransfer(
        {
          businessUid: user.uid,
          recipientVAN: idType === 'van' ? recipientId : undefined,
          recipientPhoneNumber: idType === 'phone' ? recipientId : undefined,
          recipientUid: idType === 'uid' ? recipientId : undefined,
          amount: amountNum,
          description: description || `${transferType} payment`,
          transferType
        },
        balance,
        user.businessTier || 'basic'
      );

      if (result.success) {
        toast.success('Transfer successful!');
        // Reset form
        setRecipientId('');
        setAmount('');
        setDescription('');
      } else {
        setError(result.error || 'Transfer failed');
      }
    } catch (err: any) {
      setError(err.message || 'Transfer failed');
    } finally {
      setLoading(false);
    }
  };

  const addRecipient = () => {
    if (!recipientId.trim() || !amount || !description) {
      toast.error('Please fill all recipient fields');
      return;
    }

    const amountNum = parseFloat(amount);
    if (isNaN(amountNum) || amountNum <= 0) {
      toast.error('Invalid amount');
      return;
    }

    const newRecipient: Recipient = {
      id: Date.now().toString(),
      name: description,
      identifier: recipientId,
      identifierType: detectIdentifierType(recipientId),
      amount: amountNum,
      description
    };

    setRecipients([...recipients, newRecipient]);
    setRecipientId('');
    setAmount('');
    setDescription('');
  };

  const removeRecipient = (id: string) => {
    setRecipients(recipients.filter(r => r.id !== id));
  };

  const calculateTotalAmount = () => {
    return recipients.reduce((sum, r) => sum + r.amount, 0);
  };

  const handleBulkTransfer = async () => {
    if (recipients.length === 0) {
      setError('Add at least one recipient');
      return;
    }

    const totalAmount = calculateTotalAmount();
    if (totalAmount > balance) {
      setError('Insufficient balance for bulk transfer');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const result = await processBulkB2PTransfer(
        {
          businessUid: user!.uid,
          transfers: recipients.map(r => ({
            recipientVAN: r.identifierType === 'van' ? r.identifier : undefined,
            recipientPhoneNumber: r.identifierType === 'phone' ? r.identifier : undefined,
            recipientUid: r.identifierType === 'uid' ? r.identifier : undefined,
            amount: r.amount,
            description: r.description
          })),
          batchDescription: `${transferType} batch payment`
        },
        balance,
        user?.businessTier || 'basic'
      );

      if (result.success) {
        toast.success(`Bulk transfer complete: ${result.totalProcessed} succeeded`);
        setRecipients([]);
      } else {
        setError(`Bulk transfer partially failed: ${result.totalFailed} failed`);
      }
    } catch (err: any) {
      setError(err.message || 'Bulk transfer failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto p-6">
      <div className="bg-white rounded-2xl shadow-lg p-6">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center">
            <div className="w-12 h-12 bg-gradient-to-r from-blue-500 to-indigo-600 rounded-full flex items-center justify-center mr-4">
              <UserPlus className="h-6 w-6 text-white" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-gray-900">Business Payout</h2>
              <p className="text-sm text-gray-600">Send money to personal accounts</p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-sm text-gray-600">Available Balance</p>
            <p className="text-2xl font-bold text-gray-900">{formatCurrency(balance)}</p>
          </div>
        </div>

        {/* Mode selector */}
        <div className="flex gap-4 mb-6">
          <button
            onClick={() => setMode('single')}
            className={`flex-1 py-3 px-4 rounded-lg border-2 transition flex items-center justify-center gap-2 ${
              mode === 'single'
                ? 'border-blue-500 bg-blue-50'
                : 'border-gray-200 hover:border-gray-300'
            }`}
          >
            <DollarSign className="h-5 w-5" />
            <span className="font-medium">Single Transfer</span>
          </button>
          <button
            onClick={() => setMode('bulk')}
            className={`flex-1 py-3 px-4 rounded-lg border-2 transition flex items-center justify-center gap-2 ${
              mode === 'bulk'
                ? 'border-blue-500 bg-blue-50'
                : 'border-gray-200 hover:border-gray-300'
            }`}
          >
            <Users className="h-5 w-5" />
            <span className="font-medium">Bulk Transfer</span>
          </button>
        </div>

        {/* Transfer type selector */}
        <div className="mb-6">
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Transfer Type
          </label>
          <select
            value={transferType}
            onChange={(e) => setTransferType(e.target.value as any)}
            className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          >
            <option value="payroll">Payroll</option>
            <option value="refund">Refund</option>
            <option value="payout">Payout</option>
            <option value="other">Other</option>
          </select>
        </div>

        {/* Single transfer form */}
        {mode === 'single' ? (
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Recipient (VAN, Phone, or User ID)
              </label>
              <input
                type="text"
                value={recipientId}
                onChange={(e) => setRecipientId(e.target.value)}
                placeholder="PP1234567X or 0712345678"
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Amount (KES)
              </label>
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Description
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Payment description"
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>

            {error && (
              <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-lg">
                <AlertCircle className="h-5 w-5 text-red-500" />
                <span className="text-sm text-red-700">{error}</span>
              </div>
            )}

            <button
              onClick={handleSingleTransfer}
              disabled={loading}
              className="w-full py-3 px-4 bg-gradient-to-r from-blue-500 to-indigo-600 text-white font-semibold rounded-lg hover:from-blue-600 hover:to-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
            >
              {loading ? 'Processing...' : 'Send Payment'}
            </button>
          </div>
        ) : (
          /* Bulk transfer */
          <div className="space-y-6">
            {/* Add recipient form */}
            <div className="bg-gray-50 rounded-lg p-4 space-y-3">
              <h3 className="font-semibold text-gray-900">Add Recipient</h3>
              <div className="grid grid-cols-3 gap-3">
                <input
                  type="text"
                  value={recipientId}
                  onChange={(e) => setRecipientId(e.target.value)}
                  placeholder="Recipient ID"
                  className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                />
                <input
                  type="number"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="Amount"
                  className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                />
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Description"
                  className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <button
                onClick={addRecipient}
                className="w-full py-2 px-4 bg-blue-500 text-white font-medium rounded-lg hover:bg-blue-600 transition"
              >
                Add to List
              </button>
            </div>

            {/* Recipients list */}
            {recipients.length > 0 && (
              <div>
                <h3 className="font-semibold text-gray-900 mb-3">
                  Recipients ({recipients.length})
                </h3>
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {recipients.map((recipient) => (
                    <div
                      key={recipient.id}
                      className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
                    >
                      <div className="flex-1">
                        <p className="font-medium text-gray-900">{recipient.description}</p>
                        <p className="text-sm text-gray-600">{recipient.identifier}</p>
                      </div>
                      <div className="flex items-center gap-4">
                        <span className="font-semibold text-gray-900">
                          {formatCurrency(recipient.amount)}
                        </span>
                        <button
                          onClick={() => removeRecipient(recipient.id)}
                          className="text-red-500 hover:text-red-700"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Total */}
                <div className="mt-4 p-4 bg-blue-50 rounded-lg flex justify-between items-center">
                  <span className="font-semibold text-gray-900">Total Amount:</span>
                  <span className="text-2xl font-bold text-blue-600">
                    {formatCurrency(calculateTotalAmount())}
                  </span>
                </div>

                {error && (
                  <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-lg">
                    <AlertCircle className="h-5 w-5 text-red-500" />
                    <span className="text-sm text-red-700">{error}</span>
                  </div>
                )}

                <button
                  onClick={handleBulkTransfer}
                  disabled={loading}
                  className="w-full py-3 px-4 bg-gradient-to-r from-blue-500 to-indigo-600 text-white font-semibold rounded-lg hover:from-blue-600 hover:to-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
                >
                  {loading ? 'Processing Bulk Transfer...' : `Send to ${recipients.length} Recipients`}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default B2PPayment;
