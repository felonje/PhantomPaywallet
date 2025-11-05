import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { User, Briefcase, ArrowRight, Check } from 'lucide-react';

interface AccountTypeSelectionProps {
  onSelectAccountType: (type: 'personal' | 'business') => void;
}

const AccountTypeSelection: React.FC<AccountTypeSelectionProps> = ({ onSelectAccountType }) => {
  const [selectedType, setSelectedType] = useState<'personal' | 'business' | null>(null);
  const navigate = useNavigate();

  const handleContinue = () => {
    if (selectedType) {
      onSelectAccountType(selectedType);
    }
  };

  return (
    <div className="w-full space-y-6">
      <div className="text-center mb-8">
        <h3 className="text-2xl font-bold text-slate-900 mb-2">
          Choose Your Account Type
        </h3>
        <p className="text-slate-600">
          Select the type of account that best suits your needs
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Personal Account */}
        <button
          onClick={() => setSelectedType('personal')}
          className={`relative p-6 rounded-xl border-2 transition-all duration-200 text-left ${
            selectedType === 'personal'
              ? 'border-blue-600 bg-blue-50 shadow-lg'
              : 'border-slate-200 hover:border-blue-300 hover:shadow-md'
          }`}
        >
          {selectedType === 'personal' && (
            <div className="absolute top-4 right-4 w-6 h-6 bg-blue-600 rounded-full flex items-center justify-center">
              <Check className="w-4 h-4 text-white" />
            </div>
          )}
          
          <div className="flex items-start space-x-4">
            <div className={`p-3 rounded-lg ${
              selectedType === 'personal' ? 'bg-blue-100' : 'bg-slate-100'
            }`}>
              <User className={`w-8 h-8 ${
                selectedType === 'personal' ? 'text-blue-600' : 'text-slate-600'
              }`} />
            </div>
            
            <div className="flex-1">
              <h4 className="text-lg font-bold text-slate-900 mb-2">
                Personal Account
              </h4>
              <p className="text-sm text-slate-600 mb-3">
                Perfect for individuals managing personal finances
              </p>
              
              <ul className="space-y-2 text-sm text-slate-700">
                <li className="flex items-start">
                  <span className="mr-2">•</span>
                  <span>Send & receive money (P2P)</span>
                </li>
                <li className="flex items-start">
                  <span className="mr-2">•</span>
                  <span>Lock & Flex savings with interest</span>
                </li>
                <li className="flex items-start">
                  <span className="mr-2">•</span>
                  <span>Loans secured by savings</span>
                </li>
                <li className="flex items-start">
                  <span className="mr-2">•</span>
                  <span>Airtime & data purchases</span>
                </li>
                <li className="flex items-start">
                  <span className="mr-2">•</span>
                  <span>Rewards & referral bonuses</span>
                </li>
              </ul>
              
              <div className="mt-4 pt-4 border-t border-slate-200">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500">Interest Rate:</span>
                  <span className="font-semibold text-blue-600">Up to 18%</span>
                </div>
                <div className="flex items-center justify-between text-xs mt-1">
                  <span className="text-slate-500">Loan Rate:</span>
                  <span className="font-semibold text-blue-600">From 15%</span>
                </div>
              </div>
            </div>
          </div>
        </button>

        {/* Business Account */}
        <button
          onClick={() => setSelectedType('business')}
          className={`relative p-6 rounded-xl border-2 transition-all duration-200 text-left ${
            selectedType === 'business'
              ? 'border-green-600 bg-green-50 shadow-lg'
              : 'border-slate-200 hover:border-green-300 hover:shadow-md'
          }`}
        >
          {selectedType === 'business' && (
            <div className="absolute top-4 right-4 w-6 h-6 bg-green-600 rounded-full flex items-center justify-center">
              <Check className="w-4 h-4 text-white" />
            </div>
          )}
          
          <div className="flex items-start space-x-4">
            <div className={`p-3 rounded-lg ${
              selectedType === 'business' ? 'bg-green-100' : 'bg-slate-100'
            }`}>
              <Briefcase className={`w-8 h-8 ${
                selectedType === 'business' ? 'text-green-600' : 'text-slate-600'
              }`} />
            </div>
            
            <div className="flex-1">
              <h4 className="text-lg font-bold text-slate-900 mb-2">
                Business Account
              </h4>
              <p className="text-sm text-slate-600 mb-3">
                For businesses, merchants, and organizations
              </p>
              
              <ul className="space-y-2 text-sm text-slate-700">
                <li className="flex items-start">
                  <span className="mr-2">•</span>
                  <span>Accept customer payments (P2B)</span>
                </li>
                <li className="flex items-start">
                  <span className="mr-2">•</span>
                  <span>Business ID & QR codes</span>
                </li>
                <li className="flex items-start">
                  <span className="mr-2">•</span>
                  <span>Invoice & payment link generator</span>
                </li>
                <li className="flex items-start">
                  <span className="mr-2">•</span>
                  <span>Bulk payroll & B2B transfers</span>
                </li>
                <li className="flex items-start">
                  <span className="mr-2">•</span>
                  <span>Team management & analytics</span>
                </li>
              </ul>
              
              <div className="mt-4 pt-4 border-t border-slate-200">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500">Basic Tier:</span>
                  <span className="font-semibold text-green-600">FREE</span>
                </div>
                <div className="flex items-center justify-between text-xs mt-1">
                  <span className="text-slate-500">Premium Tiers:</span>
                  <span className="font-semibold text-green-600">From KES 800/mo</span>
                </div>
              </div>
            </div>
          </div>
        </button>
      </div>

      <button
        onClick={handleContinue}
        disabled={!selectedType}
        className="w-full flex items-center justify-center space-x-2 py-3 px-4 border border-transparent rounded-lg shadow-sm text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition duration-200"
      >
        <span>Continue</span>
        <ArrowRight className="w-4 h-4" />
      </button>

      <div className="mt-4 text-center">
        <p className="text-xs text-slate-500">
          You can always switch account types later in your settings
        </p>
      </div>
    </div>
  );
};

export default AccountTypeSelection;
