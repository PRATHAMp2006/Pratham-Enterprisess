import React, { useState, useEffect } from 'react';
import { useAuthStore } from '../../store/authStore';
import { serviceRequestsService, ServiceRequest } from '../../services/serviceRequestsService';
import { 
  Wrench, 
  Clock, 
  CheckCircle, 
  ShieldCheck, 
  User, 
  Phone, 
  Plus, 
  Loader2, 
  Star, 
  AlertCircle, 
  X 
} from 'lucide-react';

export default function CustomerRequests() {
  const { user } = useAuthStore();
  const customerId = user?.customer_profiles?.[0]?.customer_id || 'CUST-1001';

  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // New Request Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newDesc, setNewDesc] = useState('');
  const [scheduledDate, setScheduledDate] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [modalError, setModalError] = useState('');

  // Rating Modal State
  const [ratingReq, setRatingReq] = useState<ServiceRequest | null>(null);
  const [stars, setStars] = useState(5);
  const [feedback, setFeedback] = useState('');
  const [isRatingSubmitting, setIsRatingSubmitting] = useState(false);

  const fetchRequests = async () => {
    setIsLoading(true);
    try {
      const data = await serviceRequestsService.getCustomerRequests(customerId);
      setRequests(data);
    } catch (err) {
      console.error('Failed to load requests:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, [customerId]);

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDesc.trim()) return;

    setIsSubmitting(true);
    setModalError('');
    try {
      await serviceRequestsService.create({
        customer_id: customerId,
        description: newDesc.trim(),
        scheduled_date: scheduledDate || undefined,
      });

      setIsModalOpen(false);
      setNewDesc('');
      setScheduledDate('');
      await fetchRequests();
    } catch (err: any) {
      setModalError(err.message || 'Failed to create request');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRatingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ratingReq) return;

    setIsRatingSubmitting(true);
    try {
      await serviceRequestsService.submitFeedback(ratingReq.id, stars, feedback);
      setRatingReq(null);
      setFeedback('');
      setStars(5);
      await fetchRequests();
    } catch (err: any) {
      alert(err.message || 'Failed to submit rating');
    } finally {
      setIsRatingSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white drop-shadow-[0_0_12px_rgba(255,255,255,0.15)]">My Service Requests</h1>
          <p className="text-cyan-200/70 text-xs sm:text-sm mt-1">
            Track status, access verification OTPs, and review past service visits.
          </p>
        </div>
        <button
          onClick={() => {
            setIsModalOpen(true);
            setModalError('');
          }}
          className="inline-flex items-center justify-center rounded-xl text-xs sm:text-sm font-bold transition-all py-2.5 px-5 bg-gradient-to-r from-cyan-400 via-teal-300 to-cyan-400 text-slate-950 shadow-[0_0_20px_rgba(6,182,212,0.45)] hover:brightness-110 active:scale-95 cursor-pointer"
        >
          <Plus className="mr-2 h-4 w-4 text-slate-950 stroke-[2.5]" />
          <span>Raise Service Call</span>
        </button>
      </div>

      {isLoading ? (
        <div className="flex justify-center items-center py-16">
          <Loader2 className="h-8 w-8 animate-spin text-cyan-400" />
        </div>
      ) : requests.length === 0 ? (
        <div className="rounded-2xl border border-cyan-500/20 bg-[#031525]/60 backdrop-blur-xl p-12 text-center shadow-[0_8px_32px_rgba(0,0,0,0.35)]">
          <div className="w-14 h-14 rounded-2xl bg-cyan-950/60 border border-cyan-500/30 flex items-center justify-center text-cyan-400 shadow-[0_0_15px_rgba(6,182,212,0.3)] mx-auto mb-4">
            <Wrench className="h-7 w-7 text-cyan-400 filter drop-shadow-[0_0_6px_rgba(6,182,212,0.6)]" />
          </div>
          <h3 className="text-lg font-bold text-white">No service requests yet</h3>
          <p className="text-xs sm:text-sm text-slate-400 mt-1 max-w-sm mx-auto">
            You don't have any active or past service requests. Raise your first request anytime!
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {requests.map((req) => {
            const report = req.service_reports?.[0];
            return (
              <div
                key={req.id}
                className="rounded-2xl border border-cyan-500/20 bg-[#031525]/60 backdrop-blur-xl p-6 shadow-[0_8px_32px_rgba(0,0,0,0.35)] hover:border-cyan-400/40 transition-all space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-cyan-500/15 pb-4">
                  <div className="flex items-center gap-3">
                    <span
                      className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold ${
                        req.status === 'COMPLETED'
                          ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-500/40 shadow-[0_0_8px_rgba(16,185,129,0.25)]'
                          : req.status === 'IN_PROGRESS'
                          ? 'bg-cyan-950/80 text-cyan-300 border border-cyan-500/40 shadow-[0_0_8px_rgba(6,182,212,0.25)]'
                          : 'bg-amber-950/80 text-amber-300 border border-amber-500/40 shadow-[0_0_8px_rgba(245,158,11,0.25)]'
                      }`}
                    >
                      {req.status === 'COMPLETED' ? (
                        <CheckCircle className="h-3.5 w-3.5 mr-1" />
                      ) : (
                        <Clock className="h-3.5 w-3.5 mr-1" />
                      )}
                      {req.status.replace('_', ' ')}
                    </span>
                    <span className="text-xs text-cyan-200/60 font-mono">
                      Request ID: <span className="text-cyan-300">{req.id.slice(0, 8)}</span>
                    </span>
                  </div>
                  <span className="text-xs text-cyan-200/60">
                    Created on {new Date(req.created_at).toLocaleDateString()}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="md:col-span-2 space-y-2">
                    <h3 className="font-semibold text-white text-base">{req.description}</h3>
                    {req.notes && (
                      <p className="text-xs text-slate-300 bg-[#010e1a]/60 p-3 rounded-xl border border-cyan-500/15">
                        <span className="font-semibold text-cyan-300">Notes:</span> {req.notes}
                      </p>
                    )}

                    {/* Technician details */}
                    {req.technician_profiles && (
                      <div className="flex items-center gap-4 text-xs text-cyan-200/70 pt-2">
                        <span className="flex items-center gap-1.5 font-medium text-slate-200">
                          <User className="h-3.5 w-3.5 text-cyan-400" />
                          Assigned Tech: {req.technician_profiles.profiles?.name || req.assigned_tech_id}
                        </span>
                        {req.technician_profiles.profiles?.phone && (
                          <span className="flex items-center gap-1.5">
                            <Phone className="h-3.5 w-3.5 text-cyan-400" />
                            {req.technician_profiles.profiles.phone}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* OTP and Verification Box */}
                  <div className="flex flex-col justify-center items-center p-4 rounded-xl bg-cyan-950/40 border border-cyan-500/25 text-center shadow-inner">
                    {req.status === 'IN_PROGRESS' || req.status === 'PENDING' ? (
                      <>
                        <ShieldCheck className="h-6 w-6 text-cyan-400 mb-1 filter drop-shadow-[0_0_6px_rgba(6,182,212,0.6)]" />
                        <p className="text-xs font-bold text-white">Completion Verification</p>
                        <p className="text-xs text-cyan-300 font-medium mt-1">
                          {req.assigned_tech_id ? 'OTP sent to your Notification feed' : 'OTP generated upon technician assignment'}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-1.5 max-w-[220px]">
                          Check your Notification Bell above for your secret 4-digit code. Share it with your technician only after work inspection.
                        </p>
                      </>
                    ) : (
                      <>
                        <CheckCircle className="h-6 w-6 text-emerald-400 mb-1 filter drop-shadow-[0_0_6px_rgba(16,185,129,0.6)]" />
                        <p className="text-xs font-semibold text-white">Service Verified & Completed</p>
                        {report?.rating ? (
                          <div className="flex items-center gap-1 mt-2">
                            {[1, 2, 3, 4, 5].map((s) => (
                              <Star
                                key={s}
                                className={`h-4 w-4 ${
                                  s <= (report.rating || 0)
                                    ? 'text-amber-400 fill-amber-400'
                                    : 'text-slate-600'
                                }`}
                              />
                            ))}
                          </div>
                        ) : (
                          <button
                            onClick={() => {
                              setRatingReq(req);
                              setStars(5);
                              setFeedback('');
                            }}
                            className="mt-3 text-xs inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-500/90 text-slate-950 font-bold hover:bg-amber-400 shadow-[0_0_10px_rgba(245,158,11,0.4)] transition-all"
                          >
                            <Star className="h-3.5 w-3.5" /> Rate Service
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Raise Request Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-[#031525]/95 border border-cyan-500/30 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.8)] backdrop-blur-2xl max-w-md w-full p-6 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex justify-between items-center border-b border-cyan-500/20 pb-3">
              <h2 className="text-lg font-bold text-white">Raise New Service Request</h2>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-cyan-200">
                <X className="h-5 w-5" />
              </button>
            </div>

            {modalError && (
              <div className="p-3 bg-destructive/15 text-destructive text-xs rounded-xl flex items-center gap-2">
                <AlertCircle className="h-4 w-4" />
                <span>{modalError}</span>
              </div>
            )}

            <form onSubmit={handleCreateRequest} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Describe the Issue or Service Needed <span className="text-destructive">*</span>
                </label>
                <textarea
                  required
                  rows={3}
                  placeholder="e.g. Water taste change, TDS level high, annual filter change required, water leaking from inlet..."
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  className="w-full px-3 py-2 border border-input rounded-xl bg-background text-foreground text-sm focus:ring-2 focus:ring-primary"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">Preferred Service Date</label>
                <input
                  type="date"
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                  className="w-full px-3 py-2 border border-input rounded-xl bg-background text-foreground text-sm"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium rounded-xl border border-input hover:bg-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center px-4 py-2 text-xs font-medium rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                >
                  {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : 'Submit Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Rating & Feedback Modal */}
      {ratingReq && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-card border border-border rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex justify-between items-center border-b border-border pb-3">
              <h2 className="text-lg font-bold text-foreground">Rate Your Experience</h2>
              <button onClick={() => setRatingReq(null)} className="text-muted-foreground hover:text-foreground">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleRatingSubmit} className="space-y-4">
              <div className="text-center py-2">
                <p className="text-xs text-muted-foreground mb-3">How would you rate the technician's work?</p>
                <div className="flex justify-center items-center gap-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      type="button"
                      key={star}
                      onClick={() => setStars(star)}
                      className="p-1 hover:scale-110 transition-transform"
                    >
                      <Star
                        className={`h-7 w-7 ${
                          star <= stars ? 'text-amber-500 fill-amber-500' : 'text-muted-foreground/30'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">Feedback Comments</label>
                <textarea
                  rows={3}
                  placeholder="Share feedback on technician punctuality, cleanliness, water quality..."
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                  className="w-full px-3 py-2 border border-input rounded-xl bg-background text-foreground text-sm"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setRatingReq(null)}
                  className="px-4 py-2 text-xs font-medium rounded-xl border border-input hover:bg-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isRatingSubmitting}
                  className="inline-flex items-center px-4 py-2 text-xs font-medium rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                >
                  {isRatingSubmitting ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : 'Submit Review'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
