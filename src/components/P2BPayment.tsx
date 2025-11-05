/**
 * P2B Payment Component
 * Allows personal users to pay businesses using Business ID or QR code
 */

import React, { useState } from 'react';
import { Building, Search, QrCode, ArrowRight, AlertCircle } from 'lucide-react';
import { useWallet } from '../contexts/WalletContext';
import { processP2BTransfer } from '../utils/businessTransfers';
import { getUserByBusinessId } from '../utils/businessHelpers';
import { parseQRCodeData, validateQRCodeData } from '../utils/qrCodeGenerator';
import toast from 'react-hot-toast';

const P2BPayment: React.FC = () => {
  const { user, balance } = useWallet();
  const [step, setStep] = useState<'search' | 'confirm' | 'complete'>('search');
  const [searchMethod, setSearchMethod] = useState<'id' | 'qr'>('id');
  const [businessId, setBusinessId] = useState('');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [selectedBusiness, setSelectedBusiness] = useState<any>(null);
  const [error, setError] = useState('');

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('en-KE', {
      style: 'currency',
      currency: 'KES',
      minimumFractionDigits: 0
    }).format(value);
  };

  const handleSearchBusiness = async () => {
    if (!businessId.trim()) {
      setError('Please enter a Business ID');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const business = await getUserByBusinessId(businessId.toUpperCase());
      
      if (!business) {
        setError(`Business with ID ${businessId.toUpperCase()} not found`);
        setLoading(false);
        return;
      }

      if (business.accountType !== 'business') {
        setError('Invalid Business ID');
        setLoading(false);
        return;
      }

      setSelectedBusiness(business);
      setStep('confirm');
    } catch (err) {
      setError('Failed to find business. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleScanQR = async () => {
    // This would integrate with device camera
    toast('QR code scanning coming soon!', { icon: '📷' });
  };

  const handlePayment = async () => {
    if (!selectedBusiness || !user) return;

    const amountNum = parseFloat(amount);
    if (isNaN(amountNum) || amountNum <= 0) {
      setError('Please enter a valid amount');
      return;
    }

    if (amountNum > balance) {
      setError('Insufficient balance');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const result = await processP2BTransfer(
        {
          senderUid: user.uid,
          businessId: selectedBusiness.businessId,
          amount: amountNum,
          description: description || `Payment to ${selectedBusiness.businessProfile?.businessName}`
        },
        balance,
        user.premiumPlan || 'basic'
      );

      if (result.success) {
        setStep('complete');
        toast.success('Payment successful!');
      } else {
        setError(result.error || 'Payment failed');
      }
    } catch (err: any) {
      setError(err.message || 'Payment failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setStep('search');
    setBusinessId('');
    setAmount('');
    setDescription('');
    setSelectedBusiness(null);
    setError('');
  };

  // Step 1: Search for business
  if (step === 'search') {
    return (
      <div className="max-w-2xl mx-auto p-6">
        <div className="bg-white rounded-2xl shadow-lg p-6">
          <div className="flex items-center mb-6">
            <div className="w-12 h-12 bg-gradient-to-r from-purple-500 to-indigo-600 rounded-full flex items-center justify-center mr-4">
              <Building className="h-6 w-6 text-white" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-gray-900">Pay Business</h2>
              <p className="text-sm text-gray-600">Enter Business ID or scan QR code</p>
            </div>
          </div>

          {/* Search method selector */}
          <div className="flex gap-4 mb-6">
            <button
              onClick={() => setSearchMethod('id')}
              className={`flex-1 py-3 px-4 rounded-lg border-2 transition ${
                searchMethod === 'id'
                  ? 'border-purple-500 bg-purple-50'
                  : 'border-gray-200 hover:border-gray-300'
              }`}
            >
              <Search className="h-5 w-5 mx-auto mb-1" />
              <span className="text-sm font-medium">Business ID</span>
            </button>
            <button
              onClick={() => setSearchMethod('qr')}
              className={`flex-1 py-3 px-4 rounded-lg border-2 transition ${
                searchMethod === 'qr'
                  ? 'border-purple-500 bg-purple-50'
                  : 'border-gray-200 hover:border-gray-300'
              }`}
            >
              <QrCode className="h-5 w-5 mx-auto mb-1" />
              <span className="text-sm font-medium">Scan QR</span>
            </button>
          </div>

          {searchMethod === 'id' ? (
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Business ID
                </label>
                <input
                  type="text"
                  value={businessId}
                  onChange={(e) => setBusinessId(e.target.value.toUpperCase())}
                  placeholder="PH123456"
                  maxLength={8}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent uppercase"
                />
                <p className="text-xs text-gray-500 mt-1">
                  Format: PH followed by 6 digits
                </p>
              </div>

              {error && (
                <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-lg">
                  <AlertCircle className="h-5 w-5 text-red-500" />
                  <span className="text-sm text-red-700">{error}</span>
                </div>
              )}

              <button
                onClick={handleSearchBusiness}
                disabled={loading || !businessId}
                className="w-full py-3 px-4 bg-gradient-to-r from-purple-500 to-indigo-600 text-white font-semibold rounded-lg hover:from-purple-600 hover:to-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition flex items-center justify-center gap-2"
              >
                {loading ? (
                  'Searching...'
                ) : (
                  <>
                    Continue
                    <ArrowRight className="h-5 w-5" />
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="text-center py-12">
              <QrCode className="h-24 w-24 mx-auto text-gray-400 mb-4" />
              <h3 className="text-lg font-semibold text-gray-900 mb-2">Scan Business QR Code</h3>
              <p className="text-gray-600 mb-6">
                Point your camera at the business's QR code to pay
              </p>
              <button
                onClick={handleScanQR}
                className="px-6 py-3 bg-gradient-to-r from-purple-500 to-indigo-600 text-white font-semibold rounded-lg hover:from-purple-600 hover:to-indigo-700 transition"
              >
                Open Camera
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Step 2: Confirm payment
  if (step === 'confirm') {
    return (
      <div className="max-w-2xl mx-auto p-6">
        <div className="bg-white rounded-2xl shadow-lg p-6">
          <h2 className="text-2xl font-bold text-gray-900 mb-6">Confirm Payment</h2>

          {/* Business info */}
          <div className="bg-gray-50 rounded-lg p-4 mb-6">
            <div className="flex items-center gap-3 mb-2">
              <div className="w-12 h-12 bg-gradient-to-r from-purple-500 to-indigo-600 rounded-full flex items-center justify-center">
                <Building className="h-6 w-6 text-white" />
              </div>
              <div>
                <h3 className="font-semibold text-gray-900">
                  {selectedBusiness?.businessProfile?.businessName || 'Business'}
                </h3>
                <p className="text-sm text-gray-600">ID: {selectedBusiness?.businessId}</p>
              </div>
            </div>
            {selectedBusiness?.businessProfile?.verified && (
              <span className="inline-flex items-center px-2 py-1 bg-green-100 text-green-800 text-xs font-medium rounded">
                ✓ Verified Business
              </span>
            )}
          </div>

          {/* Payment form */}
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Amount (KES)
              </label>
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
              />
              <p className="text-xs text-gray-500 mt-1">
                Available: {formatCurrency(balance)}
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Description (Optional)
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What is this payment for?"
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
              />
            </div>

            {error && (
              <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-lg">
                <AlertCircle className="h-5 w-5 text-red-500" />
                <span className="text-sm text-red-700">{error}</span>
              </div>
            )}

            <div className="flex gap-3">
              <button
                onClick={() => setStep('search')}
                className="flex-1 py-3 px-4 border border-gray-300 text-gray-700 font-semibold rounded-lg hover:bg-gray-50 transition"
              >
                Back
              </button>
              <button
                onClick={handlePayment}
                disabled={loading || !amount || parseFloat(amount) <= 0}
                className="flex-1 py-3 px-4 bg-gradient-to-r from-purple-500 to-indigo-600 text-white font-semibold rounded-lg hover:from-purple-600 hover:to-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
              >
                {loading ? 'Processing...' : `Pay ${amount ? formatCurrency(parseFloat(amount)) : 'Now'}`}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Step 3: Payment complete
  return (
    <div className="max-w-2xl mx-auto p-6">
      <div className="bg-white rounded-2xl shadow-lg p-6 text-center">
        <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <svg className="h-8 w-8 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <h2 className="text-2xl font-bold text-gray-900 mb-2">Payment Successful!</h2>
        <p className="text-gray-600 mb-6">
          Your payment of {formatCurrency(parseFloat(amount))} to {selectedBusiness?.businessProfile?.businessName} has been completed.
        </p>
        <button
          onClick={resetForm}
          className="px-6 py-3 bg-gradient-to-r from-purple-500 to-indigo-600 text-white font-semibold rounded-lg hover:from-purple-600 hover:to-indigo-700 transition"
        >
          Make Another Payment
        </button>
      </div>
    </div>
  );
};

export default P2BPayment;
