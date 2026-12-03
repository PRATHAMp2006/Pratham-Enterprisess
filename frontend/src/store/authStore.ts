import { create } from 'zustand';
import { supabase, UserRole, UserProfile, isPlaceholderSupabase } from '../lib/supabase';
import { Session, Subscription } from '@supabase/supabase-js';

interface AuthState {
  user: UserProfile | null;
  session: Session | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  checkAuth: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<{ success: boolean; role?: UserRole; error?: string }>;
  signUp: (data: { name: string; email: string; password: string; phone?: string; address?: string }) => Promise<{ success: boolean; error?: string }>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<{ success: boolean; error?: string }>;
  updatePassword: (password: string) => Promise<{ success: boolean; error?: string }>;
  refreshProfile: () => Promise<void>;
}

// Module-level listener tracking to prevent duplicate subscriptions
let authSubscription: Subscription | null = null;

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  session: null,
  isAuthenticated: false,
  isLoading: true,
  error: null,

  refreshProfile: async () => {
    const { session } = get();
    if (!session?.user?.id) {
      set({ user: null, isAuthenticated: false });
      return;
    }

    try {
      // Role is strictly read from public.profiles table, NEVER user_metadata
      const { data: profile, error } = await supabase
        .from('profiles')
        .select(`
          *,
          customer_profiles(customer_id, address, city, pincode),
          technician_profiles(technician_id, availability_status, skills)
        `)
        .eq('id', session.user.id)
        .maybeSingle();

      if (error || !profile) {
        console.error('Failed to load profile or profile missing:', error?.message);
        set({ user: null, isAuthenticated: false, error: 'User profile not found' });
        return;
      }

      set({ user: profile as UserProfile, isAuthenticated: true, error: null });
    } catch (err: any) {
      console.error('Profile refresh error:', err.message);
      set({ user: null, isAuthenticated: false, error: err.message });
    }
  },

  checkAuth: async () => {
    try {
      set({ isLoading: true, error: null });

      if (isPlaceholderSupabase) {
        const savedDemo = localStorage.getItem('pratham_demo_user');
        if (savedDemo) {
          try {
            const user = JSON.parse(savedDemo);
            set({
              user,
              session: { access_token: 'demo-token', user: { id: user.id, email: user.email } } as any,
              isAuthenticated: true,
              isLoading: false,
              error: null,
            });
            return;
          } catch (_) {}
        }
        set({ user: null, session: null, isAuthenticated: false, isLoading: false });
        return;
      }

      // Register auth state listener ONLY ONCE independently of whether session exists
      if (!authSubscription) {
        const { data: authListener } = supabase.auth.onAuthStateChange(async (event, newSession) => {
          if (event === 'SIGNED_OUT' || !newSession) {
            set({ user: null, session: null, isAuthenticated: false, isLoading: false });
          } else if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
            set({ session: newSession, isAuthenticated: true });
            await get().refreshProfile();
          }
        });
        authSubscription = authListener.subscription;
      }

      const { data: { session }, error } = await supabase.auth.getSession();

      if (error || !session) {
        set({ user: null, session: null, isAuthenticated: false, isLoading: false });
        return;
      }

      // Security: Fetch role strictly from public.profiles table
      const { data: profile, error: profileErr } = await supabase
        .from('profiles')
        .select(`
          *,
          customer_profiles(customer_id, address, city, pincode),
          technician_profiles(technician_id, availability_status, skills)
        `)
        .eq('id', session.user.id)
        .maybeSingle();

      if (profileErr || !profile) {
        console.warn('Profile not found in public.profiles table for authenticated user.');
        set({
          user: null,
          session: null,
          isAuthenticated: false,
          isLoading: false,
          error: 'Your user profile could not be verified in the system. Please contact support.',
        });
        return;
      }

      set({
        user: profile as UserProfile,
        session,
        isAuthenticated: true,
        isLoading: false,
        error: null,
      });
    } catch (err: any) {
      console.error('Auth check failed:', err);
      set({ user: null, session: null, isAuthenticated: false, isLoading: false, error: err.message });
    }
  },

  signIn: async (email, password) => {
    try {
      set({ isLoading: true, error: null });

      if (isPlaceholderSupabase) {
        let demoRole: UserRole = 'ADMIN';
        let demoName = 'Super Admin';
        const cleanEmail = email.trim().toLowerCase();

        if (cleanEmail.includes('tech') || cleanEmail.includes('ravi') || cleanEmail.includes('rajesh')) {
          demoRole = 'TECHNICIAN';
          demoName = cleanEmail.includes('rajesh') ? 'Rajesh Tech' : 'Ravi Technician';
        } else if (cleanEmail.includes('crm')) {
          demoRole = 'CRM';
          demoName = 'Test CRM Staff';
        } else if (cleanEmail.includes('manager')) {
          demoRole = 'MANAGER';
          demoName = 'Operations Manager';
        } else if (cleanEmail.includes('cust')) {
          demoRole = 'CUSTOMER';
          demoName = 'Test Customer';
        }

        const mockUser: UserProfile = {
          id: 'demo-user-' + demoRole.toLowerCase(),
          email: cleanEmail,
          name: demoName,
          role: demoRole,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          customer_profiles: [{ customer_id: 'CUST-001', address: '8th Main, Saraswathipuram', city: 'Mysore', pincode: '570009' }],
          technician_profiles: [{ technician_id: 'TECH-001', availability_status: 'AVAILABLE' }],
        };

        localStorage.setItem('pratham_demo_user', JSON.stringify(mockUser));
        set({
          user: mockUser,
          session: { access_token: 'demo-token', user: { id: mockUser.id, email: mockUser.email } } as any,
          isAuthenticated: true,
          isLoading: false,
          error: null,
        });

        return { success: true, role: demoRole };
      }

      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        set({ isLoading: false, error: error.message });
        return { success: false, error: error.message };
      }

      if (data.session) {
        // Strictly fetch authorized role from public.profiles
        const { data: profile, error: profileErr } = await supabase
          .from('profiles')
          .select(`
            *,
            customer_profiles(customer_id, address, city, pincode),
            technician_profiles(technician_id, availability_status, skills)
          `)
          .eq('id', data.session.user.id)
          .maybeSingle();

        if (profileErr || !profile) {
          // If profile does not exist in database, sign out immediately
          await supabase.auth.signOut();
          set({ isLoading: false, error: 'User profile does not exist in database.' });
          return { success: false, error: 'Account profile not found in system.' };
        }

        set({
          user: profile as UserProfile,
          session: data.session,
          isAuthenticated: true,
          isLoading: false,
          error: null,
        });

        return { success: true, role: profile.role as UserRole };
      }

      set({ isLoading: false });
      return { success: false, error: 'No active session established' };
    } catch (err: any) {
      set({ isLoading: false, error: err.message });
      return { success: false, error: err.message };
    }
  },

  signUp: async ({ name, email, password, phone, address }) => {
    try {
      set({ isLoading: true, error: null });
      // Role is strictly forced to CUSTOMER for all public registrations
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            name: name.trim(),
            phone: phone?.trim(),
            address: address?.trim(),
            role: 'CUSTOMER', // Server trigger strictly ignores non-CUSTOMER anyway
          },
        },
      });

      if (error) {
        set({ isLoading: false, error: error.message });
        return { success: false, error: error.message };
      }

      if (data.session) {
        set({ session: data.session, isAuthenticated: true, isLoading: false });
        await get().refreshProfile();
      } else {
        set({ isLoading: false });
      }

      return { success: true };
    } catch (err: any) {
      set({ isLoading: false, error: err.message });
      return { success: false, error: err.message };
    }
  },

  signOut: async () => {
    set({ isLoading: true });
    localStorage.removeItem('pratham_demo_user');
    if (authSubscription) {
      authSubscription.unsubscribe();
      authSubscription = null;
    }
    await supabase.auth.signOut();
    set({ user: null, session: null, isAuthenticated: false, isLoading: false, error: null });
  },

  resetPassword: async (email) => {
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/login?type=reset`,
      });
      if (error) return { success: false, error: error.message };
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  },

  updatePassword: async (password) => {
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) return { success: false, error: error.message };
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  },
}));
