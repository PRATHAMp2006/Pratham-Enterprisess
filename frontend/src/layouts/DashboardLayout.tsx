import { useState, useEffect } from 'react';
import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { supabase } from '../lib/supabase';
import { notificationsService, Notification } from '../services/notificationsService';
import { 
  LayoutDashboard, 
  Users, 
  Package, 
  Wrench, 
  FileText, 
  LogOut, 
  Menu, 
  X,
  Bell,
  HardDrive,
  Calendar,
  ShieldCheck,
  Settings
} from 'lucide-react';

export default function DashboardLayout() {
  const { user, signOut } = useAuthStore();
  const navigate = useNavigate();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [isNotifOpen, setIsNotifOpen] = useState(false);

  useEffect(() => {
    if (!user?.id) return;

    notificationsService.getMyNotifications(user.id).then(setNotifications).catch(console.error);

    // Supabase Realtime live notification subscription
    const channel = supabase
      .channel(`user-notifications:${user.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${user.id}`,
        },
        (payload) => {
          setNotifications((prev) => [payload.new as Notification, ...prev]);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user?.id]);

  const handleLogout = async () => {
    await signOut();
    navigate('/login');
  };

  const handleMarkAsRead = async (id: string, link?: string | null) => {
    await notificationsService.markAsRead(id);
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    if (link) {
      setIsNotifOpen(false);
      navigate(link);
    }
  };

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const getNavigation = () => {
    if (user?.role === 'ADMIN' || user?.role === 'MANAGER' || user?.role === 'CRM') {
      const items = [
        { name: 'Dashboard', href: '/admin', icon: LayoutDashboard },
      ];

      if (user.role === 'ADMIN') {
        items.push({ name: 'Users & Roles', href: '/admin/users', icon: Users });
      }

      items.push(
        { name: 'Customers', href: '/admin/customers', icon: Users },
        { name: 'Products', href: '/admin/products', icon: Package },
        { name: 'Installed Assets', href: '/admin/installed-assets', icon: HardDrive },
        { name: 'AMC Contracts', href: '/admin/amc', icon: ShieldCheck },
        { name: 'Service Schedules', href: '/admin/schedules', icon: Calendar },
        { name: 'Service Catalog', href: '/admin/service-catalog', icon: Wrench },
        { name: 'Service Requests', href: '/admin/services', icon: FileText },
        { name: 'Invoices', href: '/admin/invoices', icon: FileText }
      );

      if (user.role === 'ADMIN') {
        items.push({ name: 'Company Settings', href: '/admin/settings', icon: Settings });
      }

      return items;
    }
    if (user?.role === 'TECHNICIAN') {
      return [
        { name: 'My Dashboard', href: '/technician', icon: LayoutDashboard },
        { name: 'My Tasks', href: '/technician/tasks', icon: Wrench },
        { name: 'Attendance', href: '/technician/attendance', icon: Users },
      ];
    }
    if (user?.role === 'CUSTOMER') {
      return [
        { name: 'My Dashboard', href: '/customer', icon: LayoutDashboard },
        { name: 'My Requests', href: '/customer/requests', icon: Wrench },
        { name: 'Billing History', href: '/customer/billing', icon: FileText },
      ];
    }
    return [];
  };

  const navigation = getNavigation();

  return (
    <div className="min-h-screen bg-[#020b14] text-foreground flex relative overflow-hidden">
      {/* Subtle ambient lighting */}
      <div className="fixed -top-40 left-1/4 w-[500px] h-[500px] bg-cyan-500/[0.04] rounded-full blur-[140px] pointer-events-none -z-10" />
      <div className="fixed bottom-0 right-10 w-[450px] h-[450px] bg-teal-500/[0.04] rounded-full blur-[130px] pointer-events-none -z-10" />

      {/* Desktop Sidebar */}
      <aside className="hidden md:flex flex-col w-64 bg-[#02101e]/90 backdrop-blur-xl border-r border-cyan-500/15 z-20">
        <div className="h-16 flex items-center px-5 border-b border-cyan-500/15 gap-2.5">
          <img
            src="/lotus-transparent.png"
            alt="Pratham Lotus"
            className="h-7 w-auto object-contain filter drop-shadow-[0_0_8px_rgba(6,182,212,0.7)]"
          />
          <div className="flex flex-col truncate">
            <span className="text-xs font-bold tracking-wider text-white uppercase truncate" title="Pratham Enterprises Mysore">
              Pratham Enterprises
            </span>
            <span className="text-[8px] tracking-[0.25em] text-cyan-300/70 uppercase">
              Have Faith In Us
            </span>
          </div>
        </div>
        <nav className="flex-1 px-3 py-5 space-y-1.5 overflow-y-auto relative z-10">
          {navigation.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.name}
                to={item.href}
                end={item.href === '/admin' || item.href === '/technician' || item.href === '/customer'}
                className={({ isActive }) =>
                  `flex items-center px-3.5 py-2.5 rounded-xl text-xs font-medium transition-all duration-200 ${
                    isActive 
                      ? 'bg-gradient-to-r from-cyan-500/25 to-teal-500/20 border border-cyan-400/50 shadow-[0_0_20px_rgba(6,182,212,0.35)] text-cyan-200 font-semibold' 
                      : 'text-slate-300 hover:bg-cyan-950/30 hover:text-cyan-200'
                  }`
                }
              >
                <Icon className="mr-3 h-4 w-4 flex-shrink-0 text-cyan-400" />
                {item.name}
              </NavLink>
            );
          })}
        </nav>
        {/* Subtle wave in sidebar bottom */}
        <div className="relative overflow-hidden pointer-events-none">
          <svg className="w-full h-12 opacity-30" viewBox="0 0 256 60">
            <path d="M0 40 C 60 15, 180 50, 256 25" fill="none" stroke="#22d3ee" strokeWidth="1.5" />
            <path d="M0 50 C 80 25, 170 55, 256 35" fill="none" stroke="#14b8a6" strokeWidth="1" opacity="0.6" />
          </svg>
        </div>
        <div className="p-4 border-t border-cyan-500/15 bg-[#010a14]/60">
          <div className="flex items-center">
            <div className="w-8 h-8 rounded-full bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center text-cyan-300 font-bold text-xs shadow-[0_0_10px_rgba(6,182,212,0.3)]">
              {user?.name?.charAt(0) || 'U'}
            </div>
            <div className="ml-3 truncate">
              <p className="text-xs font-semibold text-white truncate">{user?.name}</p>
              <p className="text-[10px] text-cyan-400/80 font-mono tracking-wider">{user?.role}</p>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="h-16 bg-[#02101e]/80 backdrop-blur-xl border-b border-cyan-500/15 flex items-center justify-between px-4 sm:px-6 z-20 shadow-sm relative">
          <div className="flex items-center md:hidden">
            <button
              onClick={() => setIsMobileMenuOpen(true)}
              className="text-slate-400 hover:text-cyan-200 focus:outline-none p-1.5"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center ml-2 gap-1.5">
              <img
                src="/lotus-transparent.png"
                alt="Pratham Lotus"
                className="h-5 w-auto object-contain filter drop-shadow-[0_0_6px_rgba(6,182,212,0.6)]"
              />
              <span className="text-xs font-bold text-white tracking-wide truncate">Pratham Enterprises</span>
            </div>
          </div>

          <div className="flex items-center space-x-3 ml-auto">
            {/* Notifications Popover */}
            <div className="relative">
              <button
                onClick={() => setIsNotifOpen(!isNotifOpen)}
                className="text-slate-400 hover:text-cyan-200 relative p-2 rounded-xl hover:bg-cyan-950/40 transition-colors"
              >
                <Bell className="h-5 w-5" />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 block h-2.5 w-2.5 rounded-full bg-cyan-400 ring-2 ring-[#02101e] shadow-[0_0_8px_rgba(6,182,212,0.8)]" />
                )}
              </button>

              {isNotifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-2xl bg-[#031525]/95 backdrop-blur-2xl border border-cyan-500/25 shadow-[0_12px_40px_rgba(0,0,0,0.6)] p-3.5 z-50 animate-in fade-in zoom-in-95">
                  <div className="flex justify-between items-center pb-2.5 border-b border-cyan-500/20">
                    <span className="font-bold text-xs text-white">Notifications ({unreadCount} new)</span>
                    {unreadCount > 0 && (
                      <button
                        onClick={() => user?.id && notificationsService.markAllAsRead(user.id).then(() => setNotifications(prev => prev.map(n => ({ ...n, is_read: true }))))}
                        className="text-[10px] text-cyan-300 hover:underline font-medium"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>

                  <div className="max-h-64 overflow-y-auto divide-y divide-cyan-500/15 pt-1">
                    {notifications.length === 0 ? (
                      <div className="py-6 text-center text-xs text-slate-400">
                        No notifications yet.
                      </div>
                    ) : (
                      notifications.slice(0, 6).map((notif) => (
                        <div
                          key={notif.id}
                          onClick={() => handleMarkAsRead(notif.id, notif.link)}
                          className={`p-2.5 hover:bg-cyan-950/40 cursor-pointer rounded-xl transition-colors ${
                            !notif.is_read ? 'bg-cyan-500/10 font-medium' : ''
                          }`}
                        >
                          <div className="flex justify-between items-start text-xs">
                            <span className="font-semibold text-white">{notif.title}</span>
                            <span className="text-[10px] text-cyan-300/60">
                              {new Date(notif.created_at).toLocaleDateString()}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-300 mt-0.5">{notif.message}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Subtle Divider */}
            <div className="h-5 w-px bg-cyan-500/20 mx-1" />

            <button
              onClick={handleLogout}
              className="flex items-center text-xs font-semibold text-slate-300 hover:text-cyan-200 hover:bg-cyan-950/40 transition-colors p-2 rounded-xl"
            >
              <LogOut className="h-4 w-4 mr-1.5 text-cyan-400" />
              <span>Logout</span>
            </button>
          </div>
        </header>

        {/* Page Content with ambient bottom wave ribbons */}
        <div className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto relative">
          <Outlet />

          {/* Ambient flowing wave ribbons along bottom of content */}
          <div className="fixed bottom-0 left-64 right-0 pointer-events-none overflow-hidden h-28 -z-10 opacity-35">
            <svg className="w-full h-full" preserveAspectRatio="none" viewBox="0 0 1200 120">
              <path d="M0 80 C 300 20, 600 110, 1200 50" fill="none" stroke="#22d3ee" strokeWidth="1.8" filter="drop-shadow(0 0 8px #06b6d4)" />
              <path d="M0 95 C 400 35, 800 120, 1200 70" fill="none" stroke="#14b8a6" strokeWidth="1.4" filter="drop-shadow(0 0 6px #0d9488)" />
              <path d="M0 110 C 350 60, 750 130, 1200 85" fill="none" stroke="#0891b2" strokeWidth="1.2" opacity="0.6" />
            </svg>
          </div>
        </div>
      </main>

      {/* Mobile Sidebar Overlay */}
      {isMobileMenuOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setIsMobileMenuOpen(false)}></div>
          <div className="fixed inset-y-0 left-0 flex flex-col w-64 bg-[#02101e]/95 backdrop-blur-xl border-r border-cyan-500/20 shadow-2xl transform transition-transform duration-300 ease-in-out translate-x-0">
            <div className="h-16 flex items-center justify-between px-5 border-b border-cyan-500/15">
              <div className="flex items-center gap-2">
                <img
                  src="/lotus-transparent.png"
                  alt="Pratham Lotus"
                  className="h-6 w-auto object-contain filter drop-shadow-[0_0_6px_rgba(6,182,212,0.6)]"
                />
                <span className="text-xs font-bold text-white uppercase tracking-wider">Pratham Enterprises</span>
              </div>
              <button onClick={() => setIsMobileMenuOpen(false)} className="text-slate-400 hover:text-cyan-200">
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
              {navigation.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.name}
                    to={item.href}
                    end={item.href === '/admin' || item.href === '/technician' || item.href === '/customer'}
                    onClick={() => setIsMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center px-3.5 py-2.5 rounded-xl text-xs font-medium transition-all ${
                        isActive 
                          ? 'bg-cyan-500/15 text-cyan-300 font-semibold border-l-2 border-cyan-400 shadow-[0_0_15px_rgba(6,182,212,0.2)]' 
                          : 'text-slate-400 hover:bg-cyan-950/30 hover:text-cyan-200'
                      }`
                    }
                  >
                    <Icon className="mr-3 h-4 w-4 flex-shrink-0 text-cyan-400/80" />
                    {item.name}
                  </NavLink>
                );
              })}
            </nav>
          </div>
        </div>
      )}
    </div>
  );
}
