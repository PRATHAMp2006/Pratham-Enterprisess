import { useState, useEffect } from 'react';
import { useAuthStore } from '../../store/authStore';
import { technicianService, AttendanceRecord, calculateWorkingHours } from '../../services/technicianService';
import { 
  LogIn, 
  LogOut, 
  Calendar, 
  CheckCircle2, 
  AlertCircle, 
  Loader2, 
  History 
} from 'lucide-react';

export default function TechnicianAttendance() {
  const { user } = useAuthStore();
  const techId = user?.technician_profiles?.[0]?.technician_id || 'TECH-001';

  const [todayRecord, setTodayRecord] = useState<AttendanceRecord | null>(null);
  const [history, setHistory] = useState<AttendanceRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isActionLoading, setIsActionLoading] = useState(false);
  const [actionError, setActionError] = useState('');
  const [currentTime, setCurrentTime] = useState(new Date());

  // Update clock every second
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [today, list] = await Promise.all([
        technicianService.getTodayAttendance(techId),
        technicianService.getAttendanceHistory(techId),
      ]);
      setTodayRecord(today);
      setHistory(list);
    } catch (err: any) {
      console.error('Failed to load attendance:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [techId]);

  const handleCheckIn = async () => {
    setIsActionLoading(true);
    setActionError('');
    try {
      let location = 'Mysore Service Region';
      if (navigator.geolocation) {
        try {
          const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
            navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 5000 });
          });
          location = `Lat: ${pos.coords.latitude.toFixed(4)}, Long: ${pos.coords.longitude.toFixed(4)} (Mysore)`;
        } catch {
          location = 'Mysore Central Workshop (GPS unavailable)';
        }
      }

      await technicianService.checkIn(techId, location);
      await loadData();
    } catch (err: any) {
      setActionError(err.message || 'Check-in failed');
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleCheckOut = async () => {
    setIsActionLoading(true);
    setActionError('');
    try {
      await technicianService.checkOut(techId);
      await loadData();
    } catch (err: any) {
      setActionError(err.message || 'Check-out failed');
    } finally {
      setIsActionLoading(false);
    }
  };

  const isCheckedIn = Boolean(todayRecord?.check_in);
  const isCheckedOut = Boolean(todayRecord?.check_out);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Technician Attendance</h1>
        <p className="text-muted-foreground mt-1">
          Record your daily shift check-in and check-out to calculate duty hours.
        </p>
      </div>

      {actionError && (
        <div className="p-4 bg-destructive/15 border border-destructive/20 text-destructive text-sm rounded-xl flex items-center gap-2">
          <AlertCircle className="h-4 w-4" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Today Status & Clock Card */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="md:col-span-2 rounded-2xl border border-border bg-card p-6 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex justify-between items-start">
              <div>
                <p className="text-xs uppercase font-semibold text-muted-foreground tracking-wider">Current Time</p>
                <p className="text-3xl font-extrabold text-foreground mt-1">
                  {currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                </p>
                <p className="text-sm text-muted-foreground mt-0.5">
                  {currentTime.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
                </p>
              </div>

              <div>
                {isCheckedOut ? (
                  <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-800">
                    Shift Ended
                  </span>
                ) : isCheckedIn ? (
                  <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-green-100 text-green-800 animate-pulse">
                    On Duty
                  </span>
                ) : (
                  <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800">
                    Not Checked In
                  </span>
                )}
              </div>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-muted/40 border border-border">
                <p className="text-xs text-muted-foreground">Check In Time</p>
                <p className="text-lg font-bold text-foreground mt-1">
                  {todayRecord?.check_in
                    ? new Date(todayRecord.check_in).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                    : '-- : --'}
                </p>
                <p className="text-[11px] text-muted-foreground truncate mt-1">
                  {todayRecord?.location || 'No location recorded'}
                </p>
              </div>

              <div className="p-4 rounded-xl bg-muted/40 border border-border">
                <p className="text-xs text-muted-foreground">Check Out Time</p>
                <p className="text-lg font-bold text-foreground mt-1">
                  {todayRecord?.check_out
                    ? new Date(todayRecord.check_out).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                    : '-- : --'}
                </p>
                <p className="text-[11px] text-muted-foreground mt-1">
                  {isCheckedOut ? 'Completed for today' : 'Shift active'}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-6 flex gap-3">
            {!isCheckedIn && (
              <button
                onClick={handleCheckIn}
                disabled={isActionLoading}
                className="w-full inline-flex items-center justify-center py-2.5 px-4 rounded-xl bg-green-600 text-white font-medium hover:bg-green-700 disabled:opacity-50 transition-colors shadow-sm"
              >
                {isActionLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <LogIn className="h-4 w-4 mr-2" />
                )}
                Check In for Duty
              </button>
            )}

            {isCheckedIn && !isCheckedOut && (
              <button
                onClick={handleCheckOut}
                disabled={isActionLoading}
                className="w-full inline-flex items-center justify-center py-2.5 px-4 rounded-xl bg-destructive text-destructive-foreground font-medium hover:bg-destructive/90 disabled:opacity-50 transition-colors shadow-sm"
              >
                {isActionLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <LogOut className="h-4 w-4 mr-2" />
                )}
                Check Out / End Shift
              </button>
            )}

            {isCheckedOut && (
              <div className="w-full text-center py-2.5 text-xs text-muted-foreground bg-muted/30 rounded-xl border border-border">
                Shift completed for today. See you tomorrow!
              </div>
            )}
          </div>
        </div>

        {/* Info card */}
        <div className="rounded-2xl border border-border bg-card p-6 shadow-sm flex flex-col justify-between">
          <div>
            <h3 className="font-semibold text-foreground flex items-center gap-2">
              <Calendar className="h-4 w-4 text-primary" /> Shift Guidelines
            </h3>
            <ul className="text-xs text-muted-foreground space-y-3 mt-4">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-green-600 mt-0.5 flex-shrink-0" />
                <span>Standard shift starts at 9:00 AM and ends at 6:00 PM.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-green-600 mt-0.5 flex-shrink-0" />
                <span>Always check in before accepting or starting customer service calls.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-green-600 mt-0.5 flex-shrink-0" />
                <span>Attendance records are synced to Supabase database in real-time.</span>
              </li>
            </ul>
          </div>
          <div className="p-3 bg-primary/5 rounded-xl border border-primary/10 text-xs text-primary font-medium mt-4">
            Technician ID: <span className="font-mono font-bold">{techId}</span>
          </div>
        </div>
      </div>

      {/* Attendance History Table */}
      <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-sm">
        <div className="p-5 border-b border-border flex items-center gap-2">
          <History className="h-5 w-5 text-primary" />
          <h2 className="font-semibold text-foreground">Recent Attendance History</h2>
        </div>

        {isLoading ? (
          <div className="flex justify-center items-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        ) : history.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground text-sm">
            No attendance records logged yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/50 text-muted-foreground text-xs uppercase tracking-wider">
                <tr>
                  <th className="px-6 py-3">Date</th>
                  <th className="px-6 py-3">Check In</th>
                  <th className="px-6 py-3">Check Out</th>
                  <th className="px-6 py-3">Hours</th>
                  <th className="px-6 py-3">Location</th>
                  <th className="px-6 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {history.map((rec) => (
                  <tr key={rec.id} className="hover:bg-muted/20">
                    <td className="px-6 py-4 font-medium text-foreground">{rec.date}</td>
                    <td className="px-6 py-4 text-muted-foreground">
                      {rec.check_in
                        ? new Date(rec.check_in).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                        : '--'}
                    </td>
                    <td className="px-6 py-4 text-muted-foreground">
                      {rec.check_out
                        ? new Date(rec.check_out).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                        : '--'}
                    </td>
                    <td className="px-6 py-4 font-mono text-xs text-foreground font-semibold">
                      {calculateWorkingHours(rec.check_in, rec.check_out)}
                    </td>
                    <td className="px-6 py-4 text-xs text-muted-foreground max-w-xs truncate">
                      {rec.location || 'Mysore Area'}
                    </td>
                    <td className="px-6 py-4">
                      {rec.check_in && rec.check_out ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-green-100 text-green-800">
                          Complete
                        </span>
                      ) : rec.check_in ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-blue-100 text-blue-800">
                          In Progress
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-slate-100 text-slate-800">
                          Pending
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
