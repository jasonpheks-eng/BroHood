import React, { useState } from 'react';
import { Lock, X, ShieldAlert, LogOut, ArrowRight, Loader2 } from 'lucide-react';
import { User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db, googleProvider, signInWithPopup, signOut } from '../../firebase';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'wtlmerch@gmail.com';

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
  onClose: () => void;
  onSuccess: () => void;
}

export const AdminLoginModal: React.FC<AdminLoginModalProps> = ({
  isOpen,
  currentUser,
  isAuthorizedAdmin,
  onClose,
  onSuccess,
}) => {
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
          className="absolute top-4 right-4 p-2 text-zinc-400 hover:text-black transition-colors"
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
              Firebase Verified Store Management
            </p>
          </div>
        </div>

        <div className="space-y-4">
          {currentUser && isAuthorizedAdmin ? (
            <div className="space-y-4">
              <div className="border border-zinc-200 bg-zinc-50 p-3.5 text-xs">
                <p className="text-[10px] font-black uppercase tracking-widest text-zinc-500 mb-1">
                  Signed In As Admin
                </p>
                <p className="font-mono font-bold text-black break-all">{currentUser.email}</p>
              </div>
              <div className="flex items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={loading}
                  className="px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-zinc-600 hover:text-black border border-zinc-300 inline-flex items-center gap-2 transition-colors disabled:opacity-50"
                >
                  <LogOut size={14} />
                  <span>Switch Account</span>
                </button>
                <button
                  type="button"
                  onClick={unlockAndEnter}
                  className="bg-black text-white hover:bg-zinc-800 px-6 py-2.5 text-xs font-black uppercase tracking-[0.18em] transition-colors inline-flex items-center gap-2 shadow-md"
                >
                  <span>Open Admin</span>
                  <ArrowRight size={14} />
                </button>
              </div>
            </div>
          ) : (
            <>
              <p className="text-xs text-zinc-600 leading-relaxed">
                Sign in with your authorized Google account to manage products, studio gallery
                media, and store settings in Firebase.
              </p>

              {currentUser && !isAuthorizedAdmin && (
                <div className="border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 space-y-2">
                  <p className="font-bold">
                    Signed in as {currentUser.email || 'another account'} (not an authorized admin).
                  </p>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    disabled={loading}
                    className="text-[11px] font-black uppercase tracking-wider underline hover:text-rose-900"
                  >
                    Sign out and switch Google account
                  </button>
                </div>
              )}

              {errorMsg && (
                <p className="flex items-start gap-2 text-[11px] font-bold text-rose-600 bg-rose-50 border border-rose-200 p-3">
                  <ShieldAlert size={14} className="shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </p>
              )}

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-zinc-100">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-zinc-500 hover:text-black"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={loading}
                  className="bg-black text-white hover:bg-zinc-800 px-6 py-2.5 text-xs font-black uppercase tracking-[0.18em] transition-colors inline-flex items-center gap-2 shadow-md disabled:opacity-60"
                >
                  {loading ? (
                    <>
                      <Loader2 size={14} className="animate-spin" />
                      <span>Signing In...</span>
                    </>
                  ) : (
                    <span>Sign In With Google</span>
                  )}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
