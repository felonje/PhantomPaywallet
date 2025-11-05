import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, QrCode, Download, Eye, DollarSign, Scan } from 'lucide-react';
import { useBusinessContext } from '../../contexts/BusinessContext';
import { getQRCodeStats, getQRCodeDownloadUrl } from '../../utils/qrCodeUtils';
import { formatBusinessCurrency } from '../../utils/businessUtils';

const QRCodeList: React.FC = () => {
  const navigate = useNavigate();
  const { qrCodes, getQRCodes, loading } = useBusinessContext();

  useEffect(() => {
    getQRCodes();
  }, []);

  const stats = getQRCodeStats(qrCodes);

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
          <h1 className="text-3xl font-bold text-slate-900 mb-2">QR Codes</h1>
          <p className="text-slate-600">Generate and manage payment QR codes</p>
        </div>
        
        <button
          onClick={() => navigate('/business/qr-codes/create')}
          className="mt-4 md:mt-0 flex items-center space-x-2 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-semibold"
        >
          <Plus className="w-5 h-5" />
          <span>Create QR Code</span>
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-slate-600">Active QR Codes</span>
            <QrCode className="w-5 h-5 text-blue-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900">{stats.active}</div>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-slate-600">Total Scans</span>
            <Scan className="w-5 h-5 text-purple-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900">{stats.totalScans}</div>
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
            <span className="text-sm font-medium text-slate-600">Avg Per Scan</span>
            <DollarSign className="w-5 h-5 text-orange-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900">{formatBusinessCurrency(stats.avgPerScan)}</div>
        </div>
      </div>

      {/* QR Codes Grid */}
      {qrCodes.length === 0 ? (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-12 text-center">
          <QrCode className="w-16 h-16 text-slate-300 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-slate-900 mb-2">No QR codes yet</h3>
          <p className="text-slate-600 mb-6">Create your first QR code to start accepting payments</p>
          <button
            onClick={() => navigate('/business/qr-codes/create')}
            className="inline-flex items-center space-x-2 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-semibold"
          >
            <Plus className="w-5 h-5" />
            <span>Create QR Code</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {qrCodes.map((qr) => {
            const qrImageUrl = getQRCodeDownloadUrl(qr.qrData, 200);

            return (
              <div key={qr.id} className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
                <div className="flex items-start justify-between mb-4">
                  <h3 className="text-lg font-bold text-slate-900">{qr.type === 'static' ? 'Static' : 'Dynamic'} QR</h3>
                  <span className={`px-3 py-1 rounded-full text-xs font-medium ${
                    qr.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-600'
                  }`}>
                    {qr.status}
                  </span>
                </div>

                <div className="bg-white border-2 border-slate-200 rounded-lg p-4 mb-4">
                  <img 
                    src={qrImageUrl}
                    alt="QR Code"
                    className="w-full h-auto"
                  />
                </div>

                <div className="space-y-2 mb-4">
                  {qr.amount && (
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-slate-600">Amount</span>
                      <span className="font-semibold text-slate-900">{formatBusinessCurrency(qr.amount)}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-600">Scans</span>
                    <span className="font-semibold text-slate-900">{qr.scanCount}</span>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-600">Collected</span>
                    <span className="font-semibold text-green-600">{formatBusinessCurrency(qr.totalCollected)}</span>
                  </div>
                </div>

                <div className="flex items-center space-x-2">
                  <button className="flex-1 px-4 py-2 bg-slate-100 hover:bg-slate-200 rounded-lg text-sm font-medium flex items-center justify-center space-x-2">
                    <Download className="w-4 h-4" />
                    <span>Download</span>
                  </button>
                  <button className="flex-1 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium flex items-center justify-center space-x-2">
                    <Eye className="w-4 h-4" />
                    <span>View</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default QRCodeList;
