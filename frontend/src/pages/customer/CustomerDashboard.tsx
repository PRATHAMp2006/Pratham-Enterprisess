import React, { useState, useEffect } from 'react';
import { useAuthStore } from '../../store/authStore';
import { serviceRequestsService, ServiceRequest } from '../../services/serviceRequestsService';
import { assetsService, InstalledAsset } from '../../services/assetsService';
import { billingService, Invoice } from '../../services/billingService';
import { 
  Plus, 
  Clock, 
  FileText, 
  Wrench, 
  Loader2, 
  ShieldCheck, 
  HardDrive, 
  Droplet,
  X 
} from 'lucide-react';
import { Link } from 'react-router-dom';

export default function CustomerDashboard() {
  const { user } = useAuthStore();
  const customerId = user?.customer_profiles?.[0]?.customer_id || 'CUST-001';

  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [assets, setAssets] = useState<InstalledAsset[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    description: '',
    scheduledDate: '',
  });
  const [formError, setFormError] = useState('');

  const fetchDashboardData = async () => {
    setIsLoading(true);
    try {
      const [reqData, assetData, invData] = await Promise.all([
        serviceRequestsService.getCustomerRequests(customerId),
        assetsService.getByCustomerId(customerId),
        billingService.getByCustomerId(customerId),
      ]);
      setRequests(reqData);
      setAssets(assetData);
      setInvoices(invData);
    } catch (error) {
      console.error('Failed to load customer dashboard data:', error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, [customerId]);

  const handleRaiseRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.description.trim()) return;

    setIsSubmitting(true);
    setFormError('');

    try {
      await serviceRequestsService.create({
        customer_id: customerId,
        description: formData.description.trim(),
        scheduled_date: formData.scheduledDate || undefined,
      });
      await fetchDashboardData();
      setIsModalOpen(false);
      setFormData({ description: '', scheduledDate: '' });
    } catch (error: any) {
      setFormError(error.message || 'Failed to raise request.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const activeRequests = requests.filter((r) => r.status === 'PENDING' || r.status === 'IN_PROGRESS').length;
  const completedServices = requests.filter((r) => r.status === 'COMPLETED').length;
  const unpaidInvoices = invoices.filter((i) => i.status === 'UNPAID').length;

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-cyan-400" />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      {/* SVG Defs for reusable card wave effects */}
      <svg className="hidden">
        <defs>
          <linearGradient id="panelWaveGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#06b6d4" stopOpacity="0.12" />
            <stop offset="50%" stopColor="#14b8a6" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#0284c7" stopOpacity="0.02" />
          </linearGradient>
        </defs>
      </svg>

      {/* Top Header: Welcome Banner & Raise Service Call Action */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white drop-shadow-[0_0_12px_rgba(255,255,255,0.15)]">
            Welcome back, <span className="text-cyan-300">{user?.name || 'Test Customer'}</span>
          </h1>
          <p className="text-cyan-200/70 text-xs sm:text-sm mt-1">
            Customer ID: <span className="font-mono font-bold text-cyan-400">{customerId}</span> • Mysore Region
          </p>
        </div>
        <button
          onClick={() => {
            setIsModalOpen(true);
            setFormError('');
          }}
          className="inline-flex items-center justify-center rounded-xl text-xs sm:text-sm font-bold transition-all py-2.5 px-5 bg-gradient-to-r from-cyan-400 via-teal-300 to-cyan-400 text-slate-950 shadow-[0_0_20px_rgba(6,182,212,0.5)] hover:brightness-110 active:scale-95 cursor-pointer"
        >
          <Plus className="mr-2 h-4 w-4 text-slate-950 stroke-[2.5]" />
          <span>Raise Service Call</span>
        </button>
      </div>

      {/* Row of 3 Metric Cards with flowing glowing waves */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
        {/* Card 1: Active Requests */}
        <div className="relative overflow-hidden rounded-2xl bg-[#031525]/60 backdrop-blur-xl border border-cyan-500/25 p-5 shadow-[0_8px_32px_rgba(0,0,0,0.35)] hover:border-cyan-400/40 transition-all hover:-translate-y-0.5">
          <div className="flex items-center relative z-10">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-cyan-950/70 border border-cyan-500/30 text-cyan-400 shadow-[0_0_12px_rgba(6,182,212,0.3)]">
              <Clock className="h-6 w-6 text-cyan-400 filter drop-shadow-[0_0_6px_rgba(6,182,212,0.5)]" />
            </div>
            <div className="ml-4">
              <p className="text-xs uppercase font-semibold text-cyan-200/70 tracking-wider">Active Requests</p>
              <p className="text-3xl font-extrabold text-white mt-0.5 tracking-tight drop-shadow-[0_0_10px_rgba(255,255,255,0.2)]">
                {activeRequests}
              </p>
            </div>
          </div>
          {/* Subtle curved wave line overlay at bottom */}
          <svg className="absolute bottom-0 right-0 w-44 h-16 pointer-events-none opacity-40 overflow-visible" viewBox="0 0 180 60">
            <path d="M0 45 C 50 15, 110 55, 180 20" fill="none" stroke="#22d3ee" strokeWidth="1.5" />
            <path d="M0 55 C 60 25, 120 60, 180 35" fill="none" stroke="#0891b2" strokeWidth="1" opacity="0.6" />
          </svg>
        </div>

        {/* Card 2: Completed Visits */}
        <div className="relative overflow-hidden rounded-2xl bg-[#031525]/60 backdrop-blur-xl border border-teal-500/25 p-5 shadow-[0_8px_32px_rgba(0,0,0,0.35)] hover:border-teal-400/40 transition-all hover:-translate-y-0.5">
          <div className="flex items-center relative z-10">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-teal-950/70 border border-teal-500/30 text-teal-400 shadow-[0_0_12px_rgba(20,184,166,0.3)]">
              <Wrench className="h-6 w-6 text-teal-400 filter drop-shadow-[0_0_6px_rgba(20,184,166,0.5)]" />
            </div>
            <div className="ml-4">
              <p className="text-xs uppercase font-semibold text-teal-200/70 tracking-wider">Completed Visits</p>
              <p className="text-3xl font-extrabold text-white mt-0.5 tracking-tight drop-shadow-[0_0_10px_rgba(255,255,255,0.2)]">
                {completedServices}
              </p>
            </div>
          </div>
          {/* Subtle curved wave line overlay at bottom */}
          <svg className="absolute bottom-0 right-0 w-44 h-16 pointer-events-none opacity-40 overflow-visible" viewBox="0 0 180 60">
            <path d="M0 45 C 50 15, 110 55, 180 20" fill="none" stroke="#2dd4bf" strokeWidth="1.5" />
            <path d="M0 55 C 60 25, 120 60, 180 35" fill="none" stroke="#0d9488" strokeWidth="1" opacity="0.6" />
          </svg>
        </div>

        {/* Card 3: Unpaid Invoices */}
        <div className="relative overflow-hidden rounded-2xl bg-[#031525]/60 backdrop-blur-xl border border-amber-500/25 p-5 shadow-[0_8px_32px_rgba(0,0,0,0.35)] hover:border-amber-400/40 transition-all hover:-translate-y-0.5">
          <div className="flex items-center relative z-10">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-950/70 border border-amber-500/30 text-amber-400 shadow-[0_0_12px_rgba(245,158,11,0.3)]">
              <FileText className="h-6 w-6 text-amber-400 filter drop-shadow-[0_0_6px_rgba(245,158,11,0.5)]" />
            </div>
            <div className="ml-4">
              <p className="text-xs uppercase font-semibold text-amber-200/70 tracking-wider">Unpaid Invoices</p>
              <p className="text-3xl font-extrabold text-white mt-0.5 tracking-tight drop-shadow-[0_0_10px_rgba(255,255,255,0.2)]">
                {unpaidInvoices}
              </p>
            </div>
          </div>
          {/* Subtle curved wave line overlay at bottom */}
          <svg className="absolute bottom-0 right-0 w-44 h-16 pointer-events-none opacity-40 overflow-visible" viewBox="0 0 180 60">
            <path d="M0 45 C 50 15, 110 55, 180 20" fill="none" stroke="#fbbf24" strokeWidth="1.5" />
            <path d="M0 55 C 60 25, 120 60, 180 35" fill="none" stroke="#d97706" strokeWidth="1" opacity="0.6" />
          </svg>
        </div>
      </div>

      {/* Installed Equipment & AMC Coverage Section */}
      <div className="rounded-2xl border border-cyan-500/20 bg-[#031525]/60 backdrop-blur-xl p-6 shadow-[0_8px_32px_rgba(0,0,0,0.35)] relative overflow-hidden">
        <div className="flex items-center justify-between mb-5 relative z-10">
          <h2 className="text-lg font-bold text-white flex items-center gap-2.5">
            <HardDrive className="h-5 w-5 text-cyan-400" />
            <span>Installed Equipment & AMC Coverage</span>
          </h2>
        </div>

        {assets.length === 0 ? (
          <div className="py-6 flex flex-col sm:flex-row items-center justify-center gap-6 relative z-10">
            {/* Stylized Glassmorphic Purifier Device with Glowing Halo Puddle */}
            <div className="relative flex flex-col items-center shrink-0">
              <div className="relative w-20 h-24 rounded-2xl bg-gradient-to-b from-[#0a2f44] via-[#051c2c] to-[#02101b] border border-cyan-400/50 p-2.5 flex flex-col items-center justify-between shadow-[0_0_25px_rgba(6,182,212,0.4)]">
                <div className="w-full h-1.5 rounded-full bg-cyan-400/80 shadow-[0_0_8px_rgba(34,211,238,0.8)]" />
                <div className="relative">
                  <div className="w-9 h-9 rounded-full bg-cyan-500/20 border border-cyan-400/40 flex items-center justify-center shadow-inner">
                    <Droplet className="h-5 w-5 text-cyan-300 fill-cyan-400/40 filter drop-shadow-[0_0_6px_rgba(34,211,238,0.8)]" />
                  </div>
                </div>
                <div className="w-2.5 h-1 rounded-full bg-cyan-400/70" />
              </div>
              {/* Glowing Halo Puddle beneath unit */}
              <div className="w-28 h-3.5 -mt-1 rounded-[100%] bg-cyan-500/30 blur-sm pointer-events-none" />
              <div className="w-20 h-2 -mt-2 rounded-[100%] bg-cyan-300/40 blur-[2px] pointer-events-none" />
            </div>

            <div className="text-center sm:text-left">
              <p className="text-sm font-semibold text-slate-200">
                No equipment registered under your account yet.
              </p>
              <p className="text-xs text-cyan-200/70 mt-1">
                Contact support to link your installed water purifier.
              </p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 relative z-10">
            {assets.map((asset) => {
              const amc = asset.amc_contracts?.[0];
              const isWarrantyActive =
                asset.warranty_end_date && new Date(asset.warranty_end_date) > new Date();

              return (
                <div
                  key={asset.id}
                  className="p-4 rounded-xl border border-cyan-500/20 bg-[#010e1a]/60 backdrop-blur-md space-y-2 hover:border-cyan-400/40 transition-all"
                >
                  <div className="flex justify-between items-start">
                    <div>
                      <h3 className="font-semibold text-white text-sm">{asset.model_name}</h3>
                      <p className="text-xs text-cyan-300/70 font-mono mt-0.5">
                        Serial: {asset.serial_number || 'N/A'}
                      </p>
                    </div>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-950/80 text-emerald-300 border border-emerald-500/30">
                      {asset.status}
                    </span>
                  </div>

                  <div className="pt-2 border-t border-cyan-500/15 grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="block text-[10px] uppercase font-semibold text-cyan-200/60">
                        Warranty
                      </span>
                      <span className={isWarrantyActive ? 'text-emerald-400 font-medium' : 'text-slate-400'}>
                        {isWarrantyActive
                          ? `Valid till ${new Date(asset.warranty_end_date!).toLocaleDateString()}`
                          : 'Expired / None'}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] uppercase font-semibold text-cyan-200/60">
                        AMC Plan
                      </span>
                      <span className={amc?.status === 'ACTIVE' ? 'text-cyan-300 font-medium' : 'text-slate-400'}>
                        {amc ? `${amc.contract_number} (${amc.status})` : 'No active AMC'}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Ambient bottom wave ribbon inside panel */}
        <svg className="absolute bottom-0 left-0 right-0 w-full h-12 pointer-events-none opacity-25 overflow-hidden" preserveAspectRatio="none" viewBox="0 0 1000 60">
          <path d="M0 45 C 300 15, 650 55, 1000 25 L 1000 60 L 0 60 Z" fill="url(#panelWaveGrad)" />
          <path d="M0 45 C 300 15, 650 55, 1000 25" fill="none" stroke="#22d3ee" strokeWidth="1.5" />
        </svg>
      </div>

      {/* Recent Service Calls Section */}
      <div className="rounded-2xl border border-cyan-500/20 bg-[#031525]/60 backdrop-blur-xl p-6 shadow-[0_8px_32px_rgba(0,0,0,0.35)] relative overflow-hidden flex flex-col">
        <div className="flex items-center justify-between mb-5 relative z-10">
          <h2 className="text-lg font-bold text-white flex items-center gap-2.5">
            <Clock className="h-5 w-5 text-cyan-400" />
            <span>Recent Service Calls</span>
          </h2>
          <Link
            to="/customer/requests"
            className="text-xs font-semibold text-cyan-300 hover:text-cyan-100 hover:underline transition-colors"
          >
            View All ({requests.length}) →
          </Link>
        </div>

        <div className="relative z-10">
          {requests.length === 0 ? (
            <div className="py-8 flex flex-col items-center justify-center text-center">
              <div className="w-14 h-14 rounded-2xl bg-cyan-950/60 border border-cyan-500/30 flex items-center justify-center text-cyan-400 shadow-[0_0_15px_rgba(6,182,212,0.3)]">
                <Wrench className="h-7 w-7 text-cyan-400 filter drop-shadow-[0_0_6px_rgba(6,182,212,0.6)]" />
              </div>
              <p className="mt-3.5 text-sm text-slate-300 font-medium">No recent requests recorded.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {requests.slice(0, 5).map((req) => (
                <div
                  key={req.id}
                  className="p-4 border border-cyan-500/15 rounded-xl bg-[#010e1a]/60 backdrop-blur-md flex flex-col sm:flex-row justify-between sm:items-center gap-3 hover:border-cyan-400/30 transition-all"
                >
                  <div>
                    <h3 className="font-semibold text-white text-sm">{req.description}</h3>
                    <p className="text-xs text-cyan-200/70 mt-0.5">
                      Requested on {new Date(req.created_at).toLocaleDateString()}
                    </p>
                    {(req.status === 'IN_PROGRESS' || req.status === 'PENDING') && req.otp_display && (
                      <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-cyan-500/15 border border-cyan-400/30 text-cyan-300 text-xs font-mono font-bold">
                        <ShieldCheck className="h-3.5 w-3.5 text-cyan-400" /> Verification OTP: {req.otp_display}
                      </div>
                    )}
                  </div>
                  <span
                    className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold ${
                      req.status === 'COMPLETED'
                        ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-500/40 shadow-[0_0_8px_rgba(16,185,129,0.25)]'
                        : req.status === 'IN_PROGRESS'
                        ? 'bg-cyan-950/80 text-cyan-300 border border-cyan-500/40 shadow-[0_0_8px_rgba(6,182,212,0.25)]'
                        : 'bg-amber-950/80 text-amber-300 border border-amber-500/40 shadow-[0_0_8px_rgba(245,158,11,0.25)]'
                    }`}
                  >
                    {req.status.replace('_', ' ')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Ambient bottom wave ribbon inside panel */}
        <svg className="absolute bottom-0 left-0 right-0 w-full h-12 pointer-events-none opacity-25 overflow-hidden" preserveAspectRatio="none" viewBox="0 0 1000 60">
          <path d="M0 45 C 350 20, 700 55, 1000 30 L 1000 60 L 0 60 Z" fill="url(#panelWaveGrad)" />
          <path d="M0 45 C 350 20, 700 55, 1000 30" fill="none" stroke="#22d3ee" strokeWidth="1.5" />
        </svg>
      </div>

      {/* Raise Service Request Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-[#031525]/95 backdrop-blur-2xl rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.8)] border border-cyan-500/30 w-full max-w-lg overflow-hidden p-6 space-y-4 animate-in zoom-in-95">
            <div className="flex justify-between items-center border-b border-cyan-500/20 pb-3">
              <h2 className="text-lg font-bold text-white">Raise Service Request</h2>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-cyan-200">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleRaiseRequest} className="space-y-4">
              {formError && (
                <div className="bg-red-950/80 text-red-200 text-xs p-3 rounded-xl border border-red-500/30">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-cyan-100 mb-1.5">
                  Describe what you need help with <span className="text-red-400">*</span>
                </label>
                <textarea
                  required
                  rows={3}
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="w-full rounded-xl border border-cyan-500/25 bg-[#010e1a]/80 p-3 text-sm text-white placeholder-slate-400/70 focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400/30 outline-none"
                  placeholder="e.g. Water purifier taste change, filter replacement, water pressure low..."
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-cyan-100 mb-1.5">Preferred Date (Optional)</label>
                <input
                  type="date"
                  value={formData.scheduledDate}
                  onChange={(e) => setFormData({ ...formData, scheduledDate: e.target.value })}
                  className="w-full rounded-xl border border-cyan-500/25 bg-[#010e1a]/80 px-3 py-2 text-sm text-white focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400/30 outline-none"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-cyan-500/20">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium rounded-xl border border-cyan-500/30 text-cyan-200 hover:bg-cyan-500/10 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center px-4 py-2 text-xs font-bold rounded-xl bg-gradient-to-r from-cyan-400 via-teal-300 to-cyan-400 text-slate-950 hover:brightness-110 shadow-[0_0_15px_rgba(6,182,212,0.4)] disabled:opacity-50 transition-all"
                >
                  {isSubmitting && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin text-slate-950" />}
                  Submit Request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
