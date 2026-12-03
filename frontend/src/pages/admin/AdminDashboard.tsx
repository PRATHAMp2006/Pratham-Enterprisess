import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { Users, Wrench, IndianRupee, Clock, ArrowRight, ShieldCheck, HardDrive, Loader2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';

export default function AdminDashboard() {
  const { user } = useAuthStore();
  const isAdmin = user?.role === 'ADMIN' || user?.role === 'MANAGER';

  const [metrics, setMetrics] = useState({
    totalCustomers: 0,
    totalTechnicians: 0,
    pendingServices: 0,
    completedServices: 0,
    totalRevenue: 0,
    pendingInvoices: 0,
    activeAssets: 0,
    recentRequests: [] as any[],
  });
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchMetrics = async () => {
      try {
        setIsLoading(true);

        const [
          custRes,
          techRes,
          pendingReqRes,
          completedReqRes,
          paidInvRes,
          unpaidInvRes,
          assetRes,
          recentReqRes,
        ] = await Promise.all([
          supabase.from('customer_profiles').select('*', { count: 'exact', head: true }),
          supabase.from('technician_profiles').select('*', { count: 'exact', head: true }),
          supabase.from('service_requests').select('*', { count: 'exact', head: true }).in('status', ['PENDING', 'IN_PROGRESS']),
          supabase.from('service_requests').select('*', { count: 'exact', head: true }).eq('status', 'COMPLETED'),
          supabase.from('invoices').select('total_amount').eq('status', 'PAID'),
          supabase.from('invoices').select('*', { count: 'exact', head: true }).eq('status', 'UNPAID'),
          supabase.from('installed_assets').select('*', { count: 'exact', head: true }).eq('status', 'ACTIVE'),
          supabase
            .from('service_requests')
            .select(`
              id,
              description,
              status,
              created_at,
              customer_profiles(customer_id, profiles(name))
            `)
            .order('created_at', { ascending: false })
            .limit(5),
        ]);

        const revenue = (paidInvRes.data || []).reduce((acc, row) => acc + Number(row.total_amount || 0), 0);

        setMetrics({
          totalCustomers: custRes.count || 0,
          totalTechnicians: techRes.count || 0,
          pendingServices: pendingReqRes.count || 0,
          completedServices: completedReqRes.count || 0,
          totalRevenue: revenue,
          pendingInvoices: unpaidInvRes.count || 0,
          activeAssets: assetRes.count || 0,
          recentRequests: recentReqRes.data || [],
        });
      } catch (error) {
        console.error('Failed to fetch dashboard metrics:', error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchMetrics();
  }, []);

  const statCards = [
    { name: 'Total Customers', value: metrics.totalCustomers, icon: Users, color: 'text-cyan-400', bgColor: 'bg-cyan-950/60 border border-cyan-500/30' },
    { name: 'Total Technicians', value: metrics.totalTechnicians, icon: Wrench, color: 'text-teal-400', bgColor: 'bg-teal-950/60 border border-teal-500/30' },
    { name: 'Active Service Calls', value: metrics.pendingServices, icon: Clock, color: 'text-amber-400', bgColor: 'bg-amber-950/60 border border-amber-500/30' },
    { name: 'Completed Services', value: metrics.completedServices, icon: ShieldCheck, color: 'text-emerald-400', bgColor: 'bg-emerald-950/60 border border-emerald-500/30' },
    { name: 'Total Revenue (INR)', value: `₹${metrics.totalRevenue.toLocaleString('en-IN')}`, icon: IndianRupee, color: 'text-cyan-300', bgColor: 'bg-cyan-950/60 border border-cyan-400/40' },
    { name: 'Active Installed Assets', value: metrics.activeAssets, icon: HardDrive, color: 'text-sky-400', bgColor: 'bg-sky-950/60 border border-sky-500/30' },
  ];

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-cyan-400" />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white drop-shadow-[0_0_12px_rgba(255,255,255,0.15)]">Operations Dashboard</h1>
        <p className="text-cyan-200/60 text-xs sm:text-sm mt-1">
          Pratham Enterprises Mysore • Real-time Supabase Database Analytics
        </p>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {statCards.map((stat) => {
          const Icon = stat.icon;
          return (
            <div
              key={stat.name}
              className="relative overflow-hidden rounded-2xl bg-[#031525]/60 backdrop-blur-xl border border-cyan-500/20 p-6 shadow-[0_8px_32px_rgba(0,0,0,0.35)] transition-all hover:border-cyan-400/40 hover:shadow-[0_0_20px_rgba(6,182,212,0.15)] hover:-translate-y-0.5"
            >
              <div className="flex items-center">
                <div className={`flex h-12 w-12 items-center justify-center rounded-xl shadow-inner ${stat.bgColor}`}>
                  <Icon className={`h-6 w-6 ${stat.color} filter drop-shadow-[0_0_6px_rgba(6,182,212,0.4)]`} />
                </div>
                <div className="ml-4">
                  <p className="text-xs uppercase font-semibold text-cyan-200/70 tracking-wider">{stat.name}</p>
                  <p className="text-2xl font-extrabold text-white tracking-tight mt-0.5 drop-shadow-[0_0_10px_rgba(255,255,255,0.15)]">{stat.value}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Quick Actions & Recent Activity Grid */}
      <div className={`grid grid-cols-1 gap-6 mt-8 ${isAdmin ? 'lg:grid-cols-2' : ''}`}>
        {/* Quick Actions */}
        {isAdmin && (
          <div className="rounded-2xl border border-cyan-500/20 bg-[#031525]/60 backdrop-blur-xl shadow-lg overflow-hidden">
            <div className="border-b border-cyan-500/15 px-6 py-4">
              <h3 className="text-lg font-bold text-white">Management Shortcuts</h3>
            </div>
            <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Link
                to="/admin/services"
                className="group flex items-center justify-between rounded-xl border border-cyan-500/15 bg-[#010e1a]/60 p-4 hover:border-cyan-400 hover:bg-cyan-500/10 hover:shadow-[0_0_15px_rgba(6,182,212,0.15)] transition-all"
              >
                <div className="flex items-center">
                  <Wrench className="h-5 w-5 text-cyan-400 group-hover:text-cyan-300 transition-colors" />
                  <span className="ml-3 font-semibold text-sm text-slate-200 group-hover:text-white transition-colors">Service Dispatch</span>
                </div>
                <ArrowRight className="h-4 w-4 text-cyan-400/60 group-hover:text-cyan-300 transform group-hover:translate-x-1 transition-all" />
              </Link>

              <Link
                to="/admin/invoices"
                className="group flex items-center justify-between rounded-xl border border-cyan-500/15 bg-[#010e1a]/60 p-4 hover:border-cyan-400 hover:bg-cyan-500/10 hover:shadow-[0_0_15px_rgba(6,182,212,0.15)] transition-all"
              >
                <div className="flex items-center">
                  <IndianRupee className="h-5 w-5 text-cyan-400 group-hover:text-cyan-300 transition-colors" />
                  <span className="ml-3 font-semibold text-sm text-slate-200 group-hover:text-white transition-colors">Generate Tax Invoice</span>
                </div>
                <ArrowRight className="h-4 w-4 text-cyan-400/60 group-hover:text-cyan-300 transform group-hover:translate-x-1 transition-all" />
              </Link>

              <Link
                to="/admin/installed-assets"
                className="group flex items-center justify-between rounded-xl border border-cyan-500/15 bg-[#010e1a]/60 p-4 hover:border-cyan-400 hover:bg-cyan-500/10 hover:shadow-[0_0_15px_rgba(6,182,212,0.15)] transition-all"
              >
                <div className="flex items-center">
                  <HardDrive className="h-5 w-5 text-cyan-400 group-hover:text-cyan-300 transition-colors" />
                  <span className="ml-3 font-semibold text-sm text-slate-200 group-hover:text-white transition-colors">Installed Assets & AMC</span>
                </div>
                <ArrowRight className="h-4 w-4 text-cyan-400/60 group-hover:text-cyan-300 transform group-hover:translate-x-1 transition-all" />
              </Link>

              <Link
                to="/admin/users"
                className="group flex items-center justify-between rounded-xl border border-cyan-500/15 bg-[#010e1a]/60 p-4 hover:border-cyan-400 hover:bg-cyan-500/10 hover:shadow-[0_0_15px_rgba(6,182,212,0.15)] transition-all"
              >
                <div className="flex items-center">
                  <Users className="h-5 w-5 text-cyan-400 group-hover:text-cyan-300 transition-colors" />
                  <span className="ml-3 font-semibold text-sm text-slate-200 group-hover:text-white transition-colors">Staff & User Directory</span>
                </div>
                <ArrowRight className="h-4 w-4 text-cyan-400/60 group-hover:text-cyan-300 transform group-hover:translate-x-1 transition-all" />
              </Link>
            </div>
          </div>
        )}

        {/* Recent Service Requests */}
        <div className="rounded-2xl border border-cyan-500/20 bg-[#031525]/60 backdrop-blur-xl shadow-lg flex flex-col">
          <div className="border-b border-cyan-500/15 px-6 py-4 flex items-center justify-between">
            <h3 className="text-lg font-bold text-white">Recent Service Calls</h3>
            <Link to="/admin/services" className="text-xs font-semibold text-cyan-300 hover:text-cyan-100 hover:underline transition-colors">
              View All →
            </Link>
          </div>
          <div className="flex-1 overflow-hidden p-4">
            {metrics.recentRequests.length === 0 ? (
              <div className="p-6 h-full flex flex-col items-center justify-center text-center">
                <Wrench className="h-8 w-8 text-cyan-500/30 mb-2" />
                <p className="text-sm text-slate-400">No recent requests recorded.</p>
              </div>
            ) : (
              <ul className="divide-y divide-cyan-500/15">
                {metrics.recentRequests.map((request: any) => (
                  <li key={request.id} className="p-3 hover:bg-cyan-950/30 rounded-xl transition-colors">
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <p className="text-sm font-semibold text-white line-clamp-1">{request.description}</p>
                        <p className="text-xs text-cyan-200/70 mt-0.5">
                          Customer: {request.customer_profiles?.profiles?.name || request.customer_profiles?.customer_id}
                        </p>
                      </div>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          request.status === 'COMPLETED'
                            ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-500/40 shadow-[0_0_8px_rgba(16,185,129,0.25)]'
                            : request.status === 'IN_PROGRESS'
                            ? 'bg-cyan-950/80 text-cyan-300 border border-cyan-500/40 shadow-[0_0_8px_rgba(6,182,212,0.25)]'
                            : 'bg-amber-950/80 text-amber-300 border border-amber-500/40 shadow-[0_0_8px_rgba(245,158,11,0.25)]'
                        }`}
                      >
                        {request.status.replace('_', ' ')}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
