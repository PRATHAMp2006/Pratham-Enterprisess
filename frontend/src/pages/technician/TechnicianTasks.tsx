import React, { useState, useEffect, useRef } from 'react';
import { useAuthStore } from '../../store/authStore';
import { serviceRequestsService, ServiceRequest } from '../../services/serviceRequestsService';
import { 
  Wrench, 
  Clock, 
  CheckCircle, 
  Search, 
  Loader2, 
  MapPin, 
  Phone, 
  User, 
  AlertCircle, 
  ShieldCheck, 
  X
} from 'lucide-react';

function SignatureCanvas({ onSave }: { onSave: (dataUrl: string) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);

  const getCoordinates = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    if ('touches' in e) {
      return {
        x: e.touches[0].clientX - rect.left,
        y: e.touches[0].clientY - rect.top,
      };
    }
    return {
      x: e.nativeEvent.offsetX,
      y: e.nativeEvent.offsetY,
    };
  };

  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    setIsDrawing(true);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCoordinates(e);
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#1e293b';
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCoordinates(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopDrawing = () => {
    setIsDrawing(false);
    if (canvasRef.current) {
      onSave(canvasRef.current.toDataURL());
    }
  };

  const clear = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      onSave('');
    }
  };

  return (
    <div className="border border-input rounded-lg bg-card overflow-hidden relative">
      <canvas
        ref={canvasRef}
        width={380}
        height={140}
        className="w-full h-[140px] touch-none cursor-crosshair bg-white"
        onMouseDown={startDrawing}
        onMouseMove={draw}
        onMouseUp={stopDrawing}
        onMouseLeave={stopDrawing}
        onTouchStart={startDrawing}
        onTouchMove={draw}
        onTouchEnd={stopDrawing}
      />
      <button
        type="button"
        onClick={clear}
        className="absolute bottom-2 right-2 text-xs bg-muted text-muted-foreground hover:text-foreground px-2.5 py-1 rounded shadow-sm"
      >
        Clear
      </button>
    </div>
  );
}

export default function TechnicianTasks() {
  const { user } = useAuthStore();
  const techId = user?.technician_profiles?.[0]?.technician_id || 'TECH-001';

  const [tasks, setTasks] = useState<ServiceRequest[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'IN_PROGRESS' | 'COMPLETED'>('ALL');

  // Completion Modal State
  const [activeTask, setActiveTask] = useState<ServiceRequest | null>(null);
  const [otpInput, setOtpInput] = useState('');
  const [notes, setNotes] = useState('');
  const [partsReplaced, setPartsReplaced] = useState('');
  const [beforeImg, setBeforeImg] = useState('');
  const [afterImg, setAfterImg] = useState('');
  const [signatureData, setSignatureData] = useState('');
  const [completionError, setCompletionError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchTasks = async () => {
    setIsLoading(true);
    try {
      const data = await serviceRequestsService.getTechnicianJobs(techId);
      setTasks(data);
    } catch (err) {
      console.error('Failed to load technician tasks:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchTasks();
  }, [techId]);

  const handleStartJob = async (taskId: string) => {
    try {
      await serviceRequestsService.startJob(taskId);
      await fetchTasks();
    } catch (err: any) {
      alert(err.message || 'Failed to start job.');
    }
  };

  const handleCompleteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTask) return;
    if (!otpInput.trim()) {
      setCompletionError('Customer 4-digit OTP is strictly required to verify job completion.');
      return;
    }

    setIsSubmitting(true);
    setCompletionError('');

    try {
      await serviceRequestsService.completeWithOtp({
        requestId: activeTask.id,
        otp: otpInput.trim(),
        notes,
        beforeImageUrl: beforeImg || undefined,
        afterImageUrl: afterImg || undefined,
        partsReplaced: partsReplaced || undefined,
        customerSignature: signatureData || undefined,
      });

      setActiveTask(null);
      setOtpInput('');
      setNotes('');
      setPartsReplaced('');
      setBeforeImg('');
      setAfterImg('');
      setSignatureData('');
      await fetchTasks();
    } catch (err: any) {
      setCompletionError(err.message || 'OTP verification failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredTasks = tasks.filter((t) => {
    const matchesStatus = statusFilter === 'ALL' || t.status === statusFilter;
    const matchesSearch =
      t.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
      t.customer_profiles?.profiles?.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      t.customer_id.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesStatus && matchesSearch;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Assigned Field Tasks</h1>
          <p className="text-muted-foreground mt-1">
            Manage your service calls, record work performed, and complete verification.
          </p>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row gap-4 items-center justify-between">
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search by customer or description..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 border border-input rounded-lg bg-card text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        <div className="flex gap-2 w-full sm:w-auto overflow-x-auto">
          {(['ALL', 'PENDING', 'IN_PROGRESS', 'COMPLETED'] as const).map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                statusFilter === st
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted text-muted-foreground hover:bg-muted/80'
              }`}
            >
              {st.replace('_', ' ')}
            </button>
          ))}
        </div>
      </div>

      {/* Task List */}
      {isLoading ? (
        <div className="flex justify-center items-center py-16">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : filteredTasks.length === 0 ? (
        <div className="rounded-xl border border-border bg-card p-12 text-center">
          <Wrench className="mx-auto h-12 w-12 text-muted-foreground/50" />
          <h3 className="mt-4 text-lg font-semibold text-foreground">No tasks found</h3>
          <p className="text-sm text-muted-foreground mt-1">
            There are no service tasks matching your selected filters.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredTasks.map((task) => (
            <div
              key={task.id}
              className="rounded-xl border border-border bg-card p-5 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between"
            >
              <div>
                <div className="flex justify-between items-start gap-2 mb-3">
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                      task.status === 'COMPLETED'
                        ? 'bg-green-100 text-green-800'
                        : task.status === 'IN_PROGRESS'
                        ? 'bg-blue-100 text-blue-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {task.status.replace('_', ' ')}
                  </span>
                  <span className="text-xs text-muted-foreground flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {new Date(task.created_at).toLocaleDateString()}
                  </span>
                </div>

                <h3 className="font-semibold text-foreground line-clamp-2 mb-2">{task.description}</h3>

                <div className="space-y-1.5 text-xs text-muted-foreground border-t border-border pt-3 mt-3">
                  <div className="flex items-center gap-2">
                    <User className="h-3.5 w-3.5 text-primary" />
                    <span className="font-medium text-foreground">
                      {task.customer_profiles?.profiles?.name || task.customer_id}
                    </span>
                  </div>
                  {task.customer_profiles?.profiles?.phone && (
                    <div className="flex items-center gap-2">
                      <Phone className="h-3.5 w-3.5 text-primary" />
                      <span>{task.customer_profiles.profiles.phone}</span>
                    </div>
                  )}
                  <div className="flex items-start gap-2">
                    <MapPin className="h-3.5 w-3.5 text-primary mt-0.5" />
                    <span className="line-clamp-2">{task.customer_profiles?.address || 'Mysore City'}</span>
                  </div>
                </div>
              </div>

              <div className="mt-5 pt-3 border-t border-border flex gap-2">
                {task.status === 'PENDING' && (
                  <button
                    onClick={() => handleStartJob(task.id)}
                    className="w-full inline-flex justify-center items-center py-2 px-3 text-xs font-medium rounded-lg bg-primary text-primary-foreground hover:bg-primary/90"
                  >
                    <Wrench className="h-3.5 w-3.5 mr-1.5" /> Start Job
                  </button>
                )}
                {task.status === 'IN_PROGRESS' && (
                  <button
                    onClick={() => {
                      setActiveTask(task);
                      setCompletionError('');
                    }}
                    className="w-full inline-flex justify-center items-center py-2 px-3 text-xs font-medium rounded-lg bg-green-600 text-white hover:bg-green-700"
                  >
                    <ShieldCheck className="h-3.5 w-3.5 mr-1.5" /> Verify & Complete (OTP)
                  </button>
                )}
                {task.status === 'COMPLETED' && (
                  <div className="w-full text-center py-1.5 text-xs text-green-600 font-medium flex items-center justify-center gap-1">
                    <CheckCircle className="h-4 w-4" /> Work Verified & Closed
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Completion Modal */}
      {activeTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-card border border-border rounded-xl shadow-xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex justify-between items-center border-b border-border pb-3">
              <div>
                <h2 className="text-lg font-bold text-foreground">Complete Service Job</h2>
                <p className="text-xs text-muted-foreground">Service Request #{activeTask.id.slice(0, 8)}</p>
              </div>
              <button
                onClick={() => setActiveTask(null)}
                className="text-muted-foreground hover:text-foreground"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {completionError && (
              <div className="p-3 bg-destructive/15 border border-destructive/20 text-destructive text-xs rounded-lg flex items-center gap-2">
                <AlertCircle className="h-4 w-4 flex-shrink-0" />
                <span>{completionError}</span>
              </div>
            )}

            <form onSubmit={handleCompleteSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Customer Verification OTP <span className="text-destructive">*</span>
                </label>
                <input
                  type="text"
                  maxLength={6}
                  required
                  placeholder="Enter 4-digit code provided by customer"
                  value={otpInput}
                  onChange={(e) => setOtpInput(e.target.value)}
                  className="w-full px-3 py-2 border border-input rounded-lg bg-background text-foreground text-sm font-mono tracking-widest focus:ring-2 focus:ring-primary"
                />
                <p className="text-[11px] text-muted-foreground mt-1">
                  The customer must provide the 4-digit OTP shown on their dashboard.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">Parts Replaced (if any)</label>
                <input
                  type="text"
                  placeholder="e.g. 80 GPD Membrane, Sediment Filter 5 Micron"
                  value={partsReplaced}
                  onChange={(e) => setPartsReplaced(e.target.value)}
                  className="w-full px-3 py-2 border border-input rounded-lg bg-background text-foreground text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">Technician Service Notes</label>
                <textarea
                  rows={2}
                  placeholder="Describe inspection, pressure test, TDS readings before & after..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 border border-input rounded-lg bg-background text-foreground text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1">Before Photo URL</label>
                  <input
                    type="url"
                    placeholder="https://..."
                    value={beforeImg}
                    onChange={(e) => setBeforeImg(e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-input rounded-lg bg-background text-foreground text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-foreground mb-1">After Photo URL</label>
                  <input
                    type="url"
                    placeholder="https://..."
                    value={afterImg}
                    onChange={(e) => setAfterImg(e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-input rounded-lg bg-background text-foreground text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">Customer Signature</label>
                <SignatureCanvas onSave={setSignatureData} />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setActiveTask(null)}
                  className="px-4 py-2 text-xs font-medium rounded-lg border border-input hover:bg-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center px-4 py-2 text-xs font-medium rounded-lg bg-green-600 text-white hover:bg-green-700 disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" /> Verifying...
                    </>
                  ) : (
                    'Verify OTP & Complete'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
