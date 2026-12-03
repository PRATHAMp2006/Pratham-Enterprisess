import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { Lock, Mail, Loader2, User, Phone, MapPin, CheckCircle2, ArrowRight, UserPlus, Eye, EyeOff } from 'lucide-react';
import AnimatedLogo from '../components/AnimatedLogo';
import AnimatedBackground from '../components/AnimatedBackground';

export default function Login() {
  const [mode, setMode] = useState<'signin' | 'signup' | 'forgot'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const navigate = useNavigate();
  const { signIn, signUp, resetPassword } = useAuthStore();

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      const res = await signIn(email, password);
      if (!res.success) {
        setError(res.error || 'Failed to sign in. Please verify your email and password.');
        return;
      }

      const role = res.role;
      if (role === 'ADMIN' || role === 'MANAGER' || role === 'CRM') {
        navigate('/admin');
      } else if (role === 'TECHNICIAN') {
        navigate('/technician');
      } else {
        navigate('/customer');
      }
    } catch (err: any) {
      setError(err.message || 'An unexpected error occurred.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      const res = await signUp({
        name,
        email,
        password,
        phone,
        address,
      });

      if (!res.success) {
        setError(res.error || 'Registration failed. Please try again.');
        return;
      }

      setSuccessMsg('Account registered successfully! You can now sign in.');
      setMode('signin');
      setPassword('');
    } catch (err: any) {
      setError(err.message || 'Registration failed');
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      const res = await resetPassword(email);
      if (!res.success) {
        setError(res.error || 'Could not send password reset email.');
        return;
      }
      setSuccessMsg('Password reset link sent to your email address.');
      setMode('signin');
    } catch (err: any) {
      setError(err.message || 'Failed to request reset');
    } finally {
      setIsLoading(false);
    }
  };

  const fillDemo = (demoEmail: string, demoPass: string) => {
    setEmail(demoEmail);
    setPassword(demoPass);
    setMode('signin');
  };

  return (
    <div className="relative min-h-screen h-screen w-full flex flex-col items-center justify-center p-3 sm:p-4 overflow-y-auto sm:overflow-hidden select-none">
      {/* Pure Dynamic Animated Background with Flowing Curved Waves & Subtle Particles */}
      <AnimatedBackground />

      {/* Main Vertically Centered Composition */}
      <div className="relative z-10 w-full max-w-[395px] flex flex-col items-center my-auto">
        {/* Luminous Celestial Arc Ring (Framing the upper logo area with bright lens flares) */}
        <div className="absolute top-[-30px] sm:top-[-20px] left-1/2 -translate-x-1/2 w-[540px] sm:w-[580px] h-[540px] sm:h-[580px] pointer-events-none select-none -z-10">
          <svg viewBox="0 0 580 580" className="w-full h-full overflow-visible">
            <defs>
              <linearGradient id="celestialRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.85" />
                <stop offset="40%" stopColor="#22d3ee" stopOpacity="0.75" />
                <stop offset="70%" stopColor="#0891b2" stopOpacity="0.25" />
                <stop offset="100%" stopColor="#0e7490" stopOpacity="0" />
              </linearGradient>
              <radialGradient id="flareMainGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
                <stop offset="25%" stopColor="#a5f3fc" stopOpacity="0.95" />
                <stop offset="60%" stopColor="#06b6d4" stopOpacity="0.4" />
                <stop offset="100%" stopColor="#06b6d4" stopOpacity="0" />
              </radialGradient>
              <linearGradient id="flareStreakGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#22d3ee" stopOpacity="0" />
                <stop offset="45%" stopColor="#ffffff" stopOpacity="0.9" />
                <stop offset="50%" stopColor="#ffffff" stopOpacity="1" />
                <stop offset="55%" stopColor="#ffffff" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#22d3ee" stopOpacity="0" />
              </linearGradient>
              <filter id="celestialGlow" x="-25%" y="-25%" width="150%" height="150%">
                <feGaussianBlur stdDeviation="3.5" result="blur1" />
                <feGaussianBlur stdDeviation="8" result="blur2" />
                <feMerge>
                  <feMergeNode in="blur2" />
                  <feMergeNode in="blur1" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Glowing Celestial Ring Circle */}
            <circle
              cx="290"
              cy="290"
              r="255"
              fill="none"
              stroke="url(#celestialRingGrad)"
              strokeWidth="1.6"
              filter="url(#celestialGlow)"
            />

            {/* Upper-Left Lens Flare Glint (~10:30 o'clock) */}
            <g transform="translate(89, 133)">
              <rect x="-70" y="-1.5" width="140" height="3" fill="url(#flareStreakGrad)" opacity="0.85" />
              <rect x="-1" y="-35" width="2" height="70" fill="url(#flareStreakGrad)" opacity="0.45" />
              <circle cx="0" cy="0" r="18" fill="url(#flareMainGlow)" opacity="0.9" />
              <circle cx="0" cy="0" r="3.5" fill="#ffffff" />
            </g>

            {/* Upper-Right Lens Flare Glint (~2:00 o'clock) */}
            <g transform="translate(499, 144)">
              <rect x="-40" y="-1" width="80" height="2" fill="url(#flareStreakGrad)" opacity="0.65" />
              <circle cx="0" cy="0" r="12" fill="url(#flareMainGlow)" opacity="0.8" />
              <circle cx="0" cy="0" r="2.5" fill="#ffffff" />
            </g>
          </svg>
        </div>

        {/* Animated Brand Identity Header */}
        <div className="mb-3 sm:mb-4">
          <AnimatedLogo />
        </div>

        {/* Refined Glassmorphism Login Card */}
        <div className="w-full rounded-[22px] p-5 sm:p-6 backdrop-blur-xl bg-[#031422]/65 border border-cyan-400/20 shadow-[0_8px_32px_0_rgba(0,0,0,0.45),0_0_35px_rgba(6,182,212,0.12)] transition-all animate-in fade-in slide-in-from-bottom-2 duration-700">
          {/* Card Header */}
          <div className="text-center mb-4">
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white drop-shadow-[0_0_10px_rgba(255,255,255,0.2)]">
              {mode === 'signin' && 'Sign In'}
              {mode === 'signup' && 'Register Customer'}
              {mode === 'forgot' && 'Reset Password'}
            </h2>
            <p className="mt-0.5 text-[11px] text-cyan-200/70">
              {mode === 'signin' && 'Access your service management account'}
              {mode === 'signup' && 'Create your customer profile to track services & AMCs.'}
              {mode === 'forgot' && 'Enter your email to receive a secure recovery link.'}
            </p>
          </div>

          {/* Feedback Alerts */}
          {error && (
            <div className="mb-3 bg-red-950/75 border border-red-500/40 text-red-200 text-xs p-2.5 rounded-xl flex items-center gap-2 backdrop-blur-md">
              <span className="inline-block w-1.5 h-1.5 rounded-full bg-red-400 animate-ping shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="mb-3 bg-emerald-950/75 border border-emerald-500/40 text-emerald-200 text-xs p-2.5 rounded-xl flex items-center gap-2 backdrop-blur-md">
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* 1. SIGN IN FORM */}
          {mode === 'signin' && (
            <form className="space-y-3" onSubmit={handleSignIn}>
              {/* Email Address Field */}
              <div className="relative flex items-center bg-[#010c17]/70 border border-cyan-500/20 rounded-xl px-3 py-2 focus-within:border-cyan-400 focus-within:ring-1 focus-within:ring-cyan-400/30 transition-all duration-300 shadow-inner">
                <Mail className="h-4 w-4 text-cyan-400/80 mr-2.5 shrink-0" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-transparent text-xs sm:text-sm text-white placeholder-slate-400/70 outline-none"
                  placeholder="Email address"
                />
              </div>

              {/* Password Field */}
              <div className="relative flex items-center bg-[#010c17]/70 border border-cyan-500/20 rounded-xl px-3 py-2 focus-within:border-cyan-400 focus-within:ring-1 focus-within:ring-cyan-400/30 transition-all duration-300 shadow-inner">
                <Lock className="h-4 w-4 text-cyan-400/80 mr-2.5 shrink-0" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-transparent text-xs sm:text-sm text-white placeholder-slate-400/70 outline-none pr-8"
                  placeholder="Password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 text-cyan-400/70 hover:text-cyan-200 transition-colors"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>

              {/* Remember Me & Forgot Password Row */}
              <div className="flex items-center justify-between text-[11px] pt-0.5">
                <label className="flex items-center gap-1.5 cursor-pointer select-none text-cyan-100/75 hover:text-cyan-100 transition-colors">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-3.5 h-3.5 rounded bg-slate-900 border-cyan-500/40 text-cyan-500 focus:ring-0 cursor-pointer accent-cyan-500"
                  />
                  <span>Remember me</span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setMode('forgot');
                    setError('');
                    setSuccessMsg('');
                  }}
                  className="text-cyan-300/80 hover:text-cyan-100 transition-colors font-medium"
                >
                  Forgot password?
                </button>
              </div>

              {/* Sign In Button with Glowing Cyan Gradient */}
              <button
                type="submit"
                disabled={isLoading}
                className="w-full mt-1.5 py-2 px-4 rounded-xl font-bold text-xs sm:text-sm text-slate-950 bg-gradient-to-r from-cyan-400 via-teal-300 to-cyan-400 hover:brightness-110 shadow-[0_0_20px_rgba(6,182,212,0.5)] hover:scale-[1.01] active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {isLoading ? (
                  <Loader2 className="animate-spin h-4 w-4 text-slate-950" />
                ) : (
                  <>
                    <ArrowRight className="h-4 w-4 text-slate-950" />
                    <span>Sign In</span>
                  </>
                )}
              </button>

              {/* Divider */}
              <div className="relative flex items-center justify-center my-2.5">
                <div className="border-t border-cyan-500/15 w-full" />
                <span className="bg-[#031422] px-2.5 text-[10px] text-cyan-300/45 uppercase tracking-widest font-mono">
                  or
                </span>
                <div className="border-t border-cyan-500/15 w-full" />
              </div>

              {/* Register Customer Button */}
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setError('');
                  setSuccessMsg('');
                }}
                className="w-full py-2 px-4 rounded-xl font-medium text-xs text-cyan-200 border border-cyan-500/30 hover:border-cyan-400 hover:bg-cyan-500/10 backdrop-blur-md transition-all flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <UserPlus className="h-3.5 w-3.5 text-cyan-400" />
                <span>Register Customer</span>
              </button>
            </form>
          )}

          {/* 2. SIGN UP FORM */}
          {mode === 'signup' && (
            <form className="space-y-2.5" onSubmit={handleSignUp}>
              <div className="relative flex items-center bg-[#010c17]/70 border border-cyan-500/20 rounded-xl px-3 py-1.5 focus-within:border-cyan-400 focus-within:ring-1 focus-within:ring-cyan-400/30">
                <User className="h-3.5 w-3.5 text-cyan-400/80 mr-2.5 shrink-0" />
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-transparent text-xs text-white placeholder-slate-400/70 outline-none"
                  placeholder="Full Name"
                />
              </div>

              <div className="relative flex items-center bg-[#010c17]/70 border border-cyan-500/20 rounded-xl px-3 py-1.5 focus-within:border-cyan-400 focus-within:ring-1 focus-within:ring-cyan-400/30">
                <Mail className="h-3.5 w-3.5 text-cyan-400/80 mr-2.5 shrink-0" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-transparent text-xs text-white placeholder-slate-400/70 outline-none"
                  placeholder="Email Address"
                />
              </div>

              <div className="relative flex items-center bg-[#010c17]/70 border border-cyan-500/20 rounded-xl px-3 py-1.5 focus-within:border-cyan-400 focus-within:ring-1 focus-within:ring-cyan-400/30">
                <Phone className="h-3.5 w-3.5 text-cyan-400/80 mr-2.5 shrink-0" />
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full bg-transparent text-xs text-white placeholder-slate-400/70 outline-none"
                  placeholder="Phone Number (10 digits)"
                />
              </div>

              <div className="relative flex items-center bg-[#010c17]/70 border border-cyan-500/20 rounded-xl px-3 py-1.5 focus-within:border-cyan-400 focus-within:ring-1 focus-within:ring-cyan-400/30">
                <MapPin className="h-3.5 w-3.5 text-cyan-400/80 mr-2.5 shrink-0" />
                <input
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full bg-transparent text-xs text-white placeholder-slate-400/70 outline-none"
                  placeholder="Installation Address (Mysore)"
                />
              </div>

              <div className="relative flex items-center bg-[#010c17]/70 border border-cyan-500/20 rounded-xl px-3 py-1.5 focus-within:border-cyan-400 focus-within:ring-1 focus-within:ring-cyan-400/30">
                <Lock className="h-3.5 w-3.5 text-cyan-400/80 mr-2.5 shrink-0" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-transparent text-xs text-white placeholder-slate-400/70 outline-none"
                  placeholder="Password (minimum 6 characters)"
                />
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-2 px-4 rounded-xl font-bold text-xs text-slate-950 bg-gradient-to-r from-cyan-400 via-teal-300 to-cyan-400 hover:brightness-110 shadow-[0_0_20px_rgba(6,182,212,0.5)] transition-all flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {isLoading ? <Loader2 className="animate-spin h-3.5 w-3.5" /> : 'Complete Registration'}
              </button>

              <button
                type="button"
                onClick={() => setMode('signin')}
                className="w-full py-1 text-[11px] text-cyan-300/80 hover:text-cyan-100 text-center transition-colors"
              >
                Already have an account? Sign In
              </button>
            </form>
          )}

          {/* 3. FORGOT PASSWORD FORM */}
          {mode === 'forgot' && (
            <form className="space-y-3" onSubmit={handleResetPassword}>
              <div className="relative flex items-center bg-[#010c17]/70 border border-cyan-500/20 rounded-xl px-3 py-2 focus-within:border-cyan-400 focus-within:ring-1 focus-within:ring-cyan-400/30">
                <Mail className="h-4 w-4 text-cyan-400/80 mr-2.5 shrink-0" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-transparent text-xs text-white placeholder-slate-400/70 outline-none"
                  placeholder="Enter registered email address"
                />
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setMode('signin')}
                  className="w-1/2 py-2 px-3 text-xs font-medium rounded-xl border border-cyan-500/30 text-cyan-200 hover:bg-cyan-500/10 transition-colors"
                >
                  Back to Sign In
                </button>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-1/2 py-2 px-3 text-xs font-bold rounded-xl text-slate-950 bg-gradient-to-r from-cyan-400 to-teal-300 hover:brightness-110 shadow-[0_0_15px_rgba(6,182,212,0.5)] transition-colors flex items-center justify-center"
                >
                  {isLoading ? <Loader2 className="animate-spin h-3.5 w-3.5" /> : 'Send Reset Link'}
                </button>
              </div>
            </form>
          )}

          {/* Quick Demo Accounts Pill Switcher */}
          <div className="mt-3.5 border-t border-cyan-500/15 pt-2.5">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[9px] font-semibold tracking-wider text-cyan-300/60 uppercase">
                Quick Demo Access:
              </span>
              <span className="text-[8px] text-cyan-400/50 font-mono">1-click fill</span>
            </div>
            <div className="grid grid-cols-4 gap-1">
              <button
                type="button"
                onClick={() => fillDemo('admin@pratham.com', 'password123')}
                className="py-1 px-1.5 rounded-lg bg-cyan-950/40 hover:bg-cyan-900/60 border border-cyan-500/20 text-cyan-100 text-[9px] font-medium text-center transition-colors"
              >
                Admin
              </button>
              <button
                type="button"
                onClick={() => fillDemo('tech1@pratham.com', 'password123')}
                className="py-1 px-1.5 rounded-lg bg-cyan-950/40 hover:bg-cyan-900/60 border border-cyan-500/20 text-cyan-100 text-[9px] font-medium text-center transition-colors"
              >
                Tech
              </button>
              <button
                type="button"
                onClick={() => fillDemo('testcrm@prathamentp.com', 'password123')}
                className="py-1 px-1.5 rounded-lg bg-cyan-950/40 hover:bg-cyan-900/60 border border-cyan-500/20 text-cyan-100 text-[9px] font-medium text-center transition-colors"
              >
                CRM
              </button>
              <button
                type="button"
                onClick={() => fillDemo('testcust@pratham.com', 'password123')}
                className="py-1 px-1.5 rounded-lg bg-cyan-950/40 hover:bg-cyan-900/60 border border-cyan-500/20 text-cyan-100 text-[9px] font-medium text-center transition-colors"
              >
                Customer
              </button>
            </div>
          </div>
        </div>

        {/* Footer info */}
        <p className="mt-2.5 text-center text-[9px] text-cyan-300/40 tracking-wider">
          © 2026 Pratham Enterprises • Mysore Water Purifier & Softener Solutions
        </p>
      </div>
    </div>
  );
}
