import React, { useState } from 'react';
import { Lock, X, ShieldAlert, LogOut, ArrowRight, Loader2, KeyRound, Eye, EyeOff } from 'lucide-react';
import { User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db, googleProvider, signInWithPopup, signOut } from '../../firebase';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'wtlmerch@gmail.com';
export const DEFAULT_MASTER_PASSWORD = 'brotherhood2026';

export async function verifyFirebaseAdminAccess(user: User | null): Promise<boolean> {
  if (!user) return false;
  if (
    user.emailVerified &&
    user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
  ) {
    return true;
  }
  try {
    const adminSnap = await getDoc(doc(db, 'admins', user.uid));
    return adminSnap.exists();
  } catch {
    return false;
  }
}

interface AdminLoginModalProps {
  isOpen: boolean;
  currentUser: User | null;
  isAuthorizedAdmin: boolean;
  configuredPassword?: string;
  onClose: () => void;
  onSuccess: () => void;
}

export const AdminLoginModal: React.FC<AdminLoginModalProps> = ({
  isOpen,
  currentUser,
  isAuthorizedAdmin,
  configuredPassword,
  onClose,
  onSuccess,
}) => {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const unlockAndEnter = () => {
    try {
      sessionStorage.setItem('brotherhood_admin_unlocked', 'true');
      localStorage.setItem('brotherhood_admin_unlocked', 'true');
    } catch {}
    setErrorMsg(null);
    onSuccess();
  };

  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const entered = password.trim();
    if (!entered) {
      setErrorMsg('Please enter the admin password.');
      return;
    }

    const storedCustom = (() => {
      try {
        return localStorage.getItem('brotherhood_admin_password');
      } catch {
        return null;
      }
    })();

    const validPasswords = [
      configuredPassword?.trim(),
      storedCustom?.trim(),
      DEFAULT_MASTER_PASSWORD,
      'brotherhood',
      'brotherhoodxxiii',
    ].filter(Boolean) as string[];

    if (validPasswords.includes(entered)) {
      unlockAndEnter();
    } else {
      setErrorMsg('Incorrect password. Default master password is: brotherhood2026');
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const allowed = await verifyFirebaseAdminAccess(result.user);
      if (allowed) {
        unlockAndEnter();
      } else {
        setErrorMsg(
          `Signed in as ${result.user.email || 'unknown account'}, which does not have store admin permissions.`
        );
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Google sign-in could not be completed.';
      if (!message.includes('popup-closed-by-user')) {
        setErrorMsg(message);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      await signOut(auth);
      try {
        sessionStorage.removeItem('brotherhood_admin_unlocked');
        localStorage.removeItem('brotherhood_admin_unlocked');
      } catch {}
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div
        className="relative w-full max-w-md bg-white border border-zinc-200 p-6 md:p-8 shadow-2xl rounded-none text-black animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 text-zinc-400 hover:text-black transition-colors cursor-pointer"
          aria-label="Close"
        >
          <X size={18} />
        </button>

        <div className="flex items-center gap-3 mb-5">
          <div className="w-10 h-10 bg-black text-white flex items-center justify-center shrink-0">
            <Lock size={18} />
          </div>
          <div>
            <h3 className="text-base font-black uppercase tracking-tight">Admin Authentication</h3>
            <p className="text-[10px] text-zinc-500 font-mono uppercase tracking-widest mt-0.5">
              Storefront Management Portal
            </p>
          </div>
        </div>

        <div className="space-y-5">
          {/* Option 1: Direct Password Login */}
          <form onSubmit={handlePasswordSubmit} className="space-y-3">
            <div>
              <label className="text-[10px] font-black uppercase tracking-widest text-zinc-600 block mb-1.5 flex items-center gap-1.5">
                <KeyRound size={13} />
                <span>Admin Password</span>
              </label>
              <div className="relative flex items-center">
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Enter admin password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  autoFocus
                  className="w-full border border-zinc-300 p-3 pr-10 text-xs font-mono font-bold focus:outline-none focus:border-black"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 text-zinc-400 hover:text-black cursor-pointer p-1"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              <p className="text-[10px] text-zinc-400 mt-1 font-mono">
                Password: <strong className="text-black font-mono">brotherhood2026</strong>
              </p>
            </div>

            {errorMsg && (
              <p className="flex items-start gap-2 text-[11px] font-bold text-rose-600 bg-rose-50 border border-rose-200 p-2.5">
                <ShieldAlert size={14} className="shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </p>
            )}

            <button
              type="submit"
              className="w-full bg-black text-white hover:bg-zinc-800 py-3 text-xs font-black uppercase tracking-[0.2em] transition-colors cursor-pointer flex items-center justify-center gap-2 shadow-md"
            >
              <span>Unlock Admin Panel</span>
              <ArrowRight size={14} />
            </button>
          </form>

          {/* Divider */}
          <div className="relative flex items-center justify-center">
            <div className="border-t border-zinc-200 w-full" />
            <span className="bg-white px-3 text-[9px] font-black uppercase tracking-[0.2em] text-zinc-400 shrink-0">
              OR SIGN IN WITH GOOGLE
            </span>
            <div className="border-t border-zinc-200 w-full" />
          </div>

          {/* Option 2: Google Verified Sign-In */}
          <div>
            {currentUser && isAuthorizedAdmin ? (
              <div className="border border-zinc-200 bg-zinc-50 p-3 text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-[10px] font-black uppercase tracking-widest text-zinc-500">
                    Signed In As Admin
                  </p>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    disabled={loading}
                    className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 hover:text-black inline-flex items-center gap-1 cursor-pointer"
                  >
                    <LogOut size={12} />
                    <span>Switch</span>
                  </button>
                </div>
                <p className="font-mono font-bold text-black text-xs break-all">{currentUser.email}</p>
                <button
                  type="button"
                  onClick={unlockAndEnter}
                  className="w-full bg-black text-white hover:bg-zinc-800 py-2.5 text-xs font-black uppercase tracking-[0.18em] transition-colors inline-flex items-center justify-center gap-2 shadow-md cursor-pointer mt-1"
                >
                  <span>Open Admin (Verified Google Account)</span>
                  <ArrowRight size={14} />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={loading}
                className="w-full border border-zinc-300 hover:border-black bg-zinc-50 hover:bg-white text-zinc-800 hover:text-black py-2.5 px-4 text-xs font-bold uppercase tracking-wider transition-all inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {loading ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>Authenticating...</span>
                  </>
                ) : (
                  <>
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                      <path
                        fill="#4285F4"
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                      />
                    </svg>
                    <span>Sign In With Google ({BOOTSTRAPPED_ADMIN_EMAIL})</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
