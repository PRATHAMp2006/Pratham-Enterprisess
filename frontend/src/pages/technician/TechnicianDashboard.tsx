import React, { useState, useEffect, useRef } from 'react';
import { useAuthStore } from '../../store/authStore';
import { serviceRequestsService, ServiceRequest } from '../../services/serviceRequestsService';
import { technicianService, AttendanceRecord } from '../../services/technicianService';
import { 
  CheckCircle, 
  Clock, 
  MapPin, 
  Loader2, 
  Phone, 
  User, 
  LogIn, 
  LogOut, 
  X, 
  ShieldCheck, 
  Wrench,
  AlertCircle 
} from 'lucide-react';
import { Link } from 'react-router-dom';

function SignatureCanvas({ onSave }: { onSave: (dataUrl: string) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);

  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    setIsDrawing(true);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let x, y;
    if ('touches' in e) {
      const rect = canvas.getBoundingClientRect();
      x = e.touches[0].clientX - rect.left;
      y = e.touches[0].clientY - rect.top;
    } else {
      x = e.nativeEvent.offsetX;
      y = e.nativeEvent.offsetY;
    }

    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#000';
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let x, y;
    if ('touches' in e) {
      const rect = canvas.getBoundingClientRect();
      x = e.touches[0].clientX - rect.left;
      y = e.touches[0].clientY - rect.top;
    } else {
      x = e.nativeEvent.offsetX;
      y = e.nativeEvent.offsetY;
    }

    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const endDrawing = () => {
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
    <div className="border border-border rounded-md bg-background overflow-hidden relative">
      <canvas
        ref={canvasRef}
        width={400}
        height={150}
        className="w-full h-[150px] touch-none cursor-crosshair bg-white"
        onMouseDown={startDrawing}
        onMouseMove={draw}
        onMouseUp={endDrawing}
        onMouseLeave={endDrawing}
        onTouchStart={startDrawing}
        onTouchMove={draw}
        onTouchEnd={endDrawing}
      />
      <button
        type="button"
        onClick={clear}
        className="absolute bottom-2 right-2 text-xs bg-slate-200 text-slate-700 px-2 py-1 rounded shadow-sm hover:bg-slate-300"
      >
        Clear
      </button>
    </div>
  );
}

export default function TechnicianDashboard() {
  const { user } = useAuthStore();
  const techId = user?.technician_profiles?.[0]?.technician_id || 'TECH-001';

  const [todayAttendance, setTodayAttendance] = useState<AttendanceRecord | null>(null);
  const [tasks, setTasks] = useState<ServiceRequest[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isUpdating, setIsUpdating] = useState<string | null>(null);
  const [isAttendanceLoading, setIsAttendanceLoading] = useState(false);

  // Completion Modal State
  const [isCompletionModalOpen, setIsCompletionModalOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState<ServiceRequest | null>(null);
  const [completionForm, setCompletionForm] = useState({
    notes: '',
    otp: '',
    customerSignature: '',
  });
  const [replacedParts, setReplacedParts] = useState([{ name: '', number: '' }]);
  const [completionError, setCompletionError] = useState('');

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [jobs, attendance] = await Promise.all([
        serviceRequestsService.getTechnicianJobs(techId),
        technicianService.getTodayAttendance(techId),
      ]);
      setTasks(jobs);
      setTodayAttendance(attendance);
    } catch (error) {
      console.error('Failed to load technician dashboard:', error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [techId]);

  const handlePunchToggle = async () => {
    setIsAttendanceLoading(true);
    try {
      if (todayAttendance?.check_in && !todayAttendance.check_out) {
        // Punch Out
        await technicianService.checkOut(techId);
      } else {
        // Punch In
        await technicianService.checkIn(techId, 'Mysore Service Center');
      }
      await loadData();
    } catch (err: any) {
      alert(err.message || 'Attendance action failed');
    } finally {
      setIsAttendanceLoading(false);
    }
  };

  const handleStatusUpdate = async (id: string) => {
    setIsUpdating(id);
    try {
      await serviceRequestsService.startJob(id);
      await loadData();
    } catch (error: any) {
      alert(error.message || 'Failed to start job.');
    } finally {
      setIsUpdating(null);
    }
  };

  const handleOpenCompletionModal = (task: ServiceRequest) => {
    setSelectedTask(task);
    setCompletionForm({ notes: '', otp: '', customerSignature: '' });
    setReplacedParts([{ name: '', number: '' }]);
    setCompletionError('');
    setIsCompletionModalOpen(true);
  };

  const handleAddPart = () => {
    setReplacedParts([...replacedParts, { name: '', number: '' }]);
  };

  const handleRemovePart = (index: number) => {
    const newParts = [...replacedParts];
    newParts.splice(index, 1);
    setReplacedParts(newParts);
  };

  const handlePartChange = (index: number, field: 'name' | 'number', value: string) => {
    const newParts = [...replacedParts];
    newParts[index][field] = value;
    setReplacedParts(newParts);
  };

  const handleCompleteJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTask) return;

    if (!completionForm.otp.trim()) {
      setCompletionError('Customer 4-digit verification OTP is required.');
      return;
    }

    setIsUpdating(selectedTask.id);
    setCompletionError('');

    const validParts = replacedParts.filter((p) => p.name.trim() !== '');
    const partsReplacedString = validParts.map((p) => p.name.trim()).join(', ');

    try {
      await serviceRequestsService.completeWithOtp({
        requestId: selectedTask.id,
        otp: completionForm.otp.trim(),
        notes: completionForm.notes,
        partsReplaced: partsReplacedString || undefined,
        customerSignature: completionForm.customerSignature || undefined,
      });

      await loadData();
      setIsCompletionModalOpen(false);
    } catch (error: any) {
      setCompletionError(error.message || 'OTP verification failed.');
    } finally {
      setIsUpdating(null);
    }
  };

  const activeTasks = tasks.filter((t) => t.status === 'IN_PROGRESS' || t.status === 'PENDING');
  const completedTasks = tasks.filter((t) => t.status === 'COMPLETED');

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const assignedToday = tasks.filter((t) => new Date(t.created_at) >= todayStart);
  const completedToday = completedTasks.filter((t) => new Date(t.created_at) >= todayStart);

  const isPunchedIn = Boolean(todayAttendance?.check_in && !todayAttendance?.check_out);

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Technician Operations Portal</h1>
          <p className="text-muted-foreground mt-1">
            Welcome back, {user?.name}. ID: <span className="font-mono font-bold text-primary">{techId}</span>
          </p>
        </div>
        <div className="flex space-x-3">
          <button
            onClick={handlePunchToggle}
            disabled={isAttendanceLoading || Boolean(todayAttendance?.check_out)}
            className={`inline-flex items-center justify-center rounded-xl text-sm font-semibold transition-colors h-10 px-4 py-2 shadow-sm border ${
              isPunchedIn
                ? 'bg-destructive/10 text-destructive border-destructive/20 hover:bg-destructive/20'
                : todayAttendance?.check_out
                ? 'bg-muted text-muted-foreground border-border cursor-not-allowed'
                : 'bg-green-600 text-white border-green-600 hover:bg-green-700'
            }`}
          >
            {isAttendanceLoading ? (
              <Loader2 className="mr-2 w-4 h-4 animate-spin" />
            ) : isPunchedIn ? (
              <LogOut className="mr-2 w-4 h-4" />
            ) : (
              <LogIn className="mr-2 w-4 h-4" />
            )}
            {todayAttendance?.check_out ? 'Shift Ended Today' : isPunchedIn ? 'Punch Out' : 'Punch In for Duty'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-card border border-border rounded-2xl shadow-sm p-6 flex flex-col items-center justify-center text-center">
          <div className="w-14 h-14 rounded-2xl bg-blue-100 flex items-center justify-center mb-3">
            <Clock className="w-7 h-7 text-blue-600" />
          </div>
          <h3 className="text-3xl font-extrabold">{assignedToday.length}</h3>
          <p className="text-xs uppercase font-semibold text-muted-foreground tracking-wider mt-1">
            Jobs Assigned Today
          </p>
        </div>

        <div className="bg-card border border-border rounded-2xl shadow-sm p-6 flex flex-col items-center justify-center text-center">
          <div className="w-14 h-14 rounded-2xl bg-amber-100 flex items-center justify-center mb-3">
            <Wrench className="w-7 h-7 text-amber-600" />
          </div>
          <h3 className="text-3xl font-extrabold">{activeTasks.length}</h3>
          <p className="text-xs uppercase font-semibold text-muted-foreground tracking-wider mt-1">
            Pending / In Progress
          </p>
        </div>

        <div className="bg-card border border-border rounded-2xl shadow-sm p-6 flex flex-col items-center justify-center text-center">
          <div className="w-14 h-14 rounded-2xl bg-green-100 flex items-center justify-center mb-3">
            <CheckCircle className="w-7 h-7 text-green-600" />
          </div>
          <h3 className="text-3xl font-extrabold">{completedToday.length}</h3>
          <p className="text-xs uppercase font-semibold text-muted-foreground tracking-wider mt-1">
            Completed Today
          </p>
        </div>
      </div>

      {/* Active Jobs Section */}
      <div className="bg-card border border-border rounded-2xl shadow-sm overflow-hidden">
        <div className="p-5 border-b border-border flex justify-between items-center">
          <h2 className="text-lg font-bold text-foreground">Current Active Jobs</h2>
          <Link to="/technician/tasks" className="text-xs text-primary font-medium hover:underline">
            View All Tasks →
          </Link>
        </div>

        <div className="p-6">
          {isLoading ? (
            <div className="flex justify-center items-center py-12">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
            </div>
          ) : activeTasks.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground text-sm">
              No active jobs assigned at the moment.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {activeTasks.map((task) => (
                <div key={task.id} className="p-5 border border-border rounded-xl bg-background flex flex-col justify-between space-y-4">
                  <div>
                    <div className="flex justify-between items-start mb-2">
                      <span className="font-semibold text-sm text-foreground">{task.description}</span>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold ${
                          task.status === 'IN_PROGRESS'
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {task.status.replace('_', ' ')}
                      </span>
                    </div>

                    <div className="space-y-1 text-xs text-muted-foreground pt-2 border-t border-border">
                      <p className="flex items-center gap-1.5 font-medium text-foreground">
                        <User className="w-3.5 h-3.5 text-primary" />
                        {task.customer_profiles?.profiles?.name || task.customer_id}
                      </p>
                      {task.customer_profiles?.profiles?.phone && (
                        <p className="flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 text-primary" />
                          {task.customer_profiles.profiles.phone}
                        </p>
                      )}
                      <p className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-primary" />
                        {task.customer_profiles?.address || 'Mysore City'}
                      </p>
                    </div>
                  </div>

                  <div className="pt-2 flex gap-2">
                    {task.status === 'PENDING' ? (
                      <button
                        onClick={() => handleStatusUpdate(task.id)}
                        disabled={isUpdating === task.id}
                        className="w-full inline-flex items-center justify-center py-2 px-3 text-xs font-medium rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                      >
                        {isUpdating === task.id ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" /> : 'Start Job'}
                      </button>
                    ) : (
                      <button
                        onClick={() => handleOpenCompletionModal(task)}
                        className="w-full inline-flex items-center justify-center py-2 px-3 text-xs font-medium rounded-lg bg-green-600 text-white hover:bg-green-700"
                      >
                        <ShieldCheck className="w-3.5 h-3.5 mr-1" /> Verify & Complete (OTP)
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Completion Modal */}
      {isCompletionModalOpen && selectedTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-card border border-border rounded-2xl shadow-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 space-y-4 animate-in zoom-in-95">
            <div className="flex justify-between items-center border-b border-border pb-3">
              <h2 className="text-lg font-bold text-foreground">Verify & Complete Job</h2>
              <button onClick={() => setIsCompletionModalOpen(false)} className="text-muted-foreground hover:text-foreground">
                <X className="h-5 w-5" />
              </button>
            </div>

            {completionError && (
              <div className="p-3 bg-destructive/15 text-destructive text-xs rounded-xl flex items-center gap-2">
                <AlertCircle className="h-4 w-4 flex-shrink-0" />
                <span>{completionError}</span>
              </div>
            )}

            <form onSubmit={handleCompleteJob} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Customer Verification OTP <span className="text-destructive">*</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={6}
                  placeholder="Enter 4-digit code provided by customer"
                  value={completionForm.otp}
                  onChange={(e) => setCompletionForm({ ...completionForm, otp: e.target.value })}
                  className="w-full px-3 py-2 border border-input rounded-xl bg-background text-foreground text-sm font-mono tracking-widest focus:ring-2 focus:ring-primary"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">Service Notes</label>
                <textarea
                  rows={2}
                  placeholder="Work performed, pressure check, TDS level..."
                  value={completionForm.notes}
                  onChange={(e) => setCompletionForm({ ...completionForm, notes: e.target.value })}
                  className="w-full px-3 py-2 border border-input rounded-xl bg-background text-foreground text-sm"
                />
              </div>

              {/* Replaced Parts */}
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="text-xs font-semibold text-foreground">Replaced Spare Parts (Optional)</label>
                  <button type="button" onClick={handleAddPart} className="text-xs text-primary hover:underline">
                    + Add Part
                  </button>
                </div>
                {replacedParts.map((part, index) => (
                  <div key={index} className="flex gap-2 mb-2">
                    <input
                      type="text"
                      placeholder="Part Name (e.g. Sediment Candle)"
                      value={part.name}
                      onChange={(e) => handlePartChange(index, 'name', e.target.value)}
                      className="flex-1 px-2.5 py-1.5 border border-input rounded-lg bg-background text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Part / Model #"
                      value={part.number}
                      onChange={(e) => handlePartChange(index, 'number', e.target.value)}
                      className="w-28 px-2.5 py-1.5 border border-input rounded-lg bg-background text-xs"
                    />
                    {replacedParts.length > 1 && (
                      <button type="button" onClick={() => handleRemovePart(index)} className="text-muted-foreground hover:text-destructive">
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">Customer Signature</label>
                <SignatureCanvas onSave={(dataUrl) => setCompletionForm({ ...completionForm, customerSignature: dataUrl })} />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsCompletionModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium rounded-xl border border-input hover:bg-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={Boolean(isUpdating)}
                  className="inline-flex items-center px-4 py-2 text-xs font-medium rounded-xl bg-green-600 text-white hover:bg-green-700 disabled:opacity-50"
                >
                  {isUpdating ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" /> : 'Confirm & Complete'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
