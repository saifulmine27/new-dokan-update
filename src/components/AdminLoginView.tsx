import { useEffect, useState } from 'react';
import { Eye, EyeOff, Lock, Moon, ShieldCheck, Store, Sun, User, Users } from 'lucide-react';
import { Language, ThemeMode } from '../types/store';
import { AuthActionResult, UserRole } from '../hooks/useAdminAuth';

interface AdminLoginViewProps {
  shopName: string;
  lang: Language;
  theme: ThemeMode;
  configured: boolean;
  usernameHint: string;
  staffCount: number;
  onChangeLanguage: (lang: Language) => void;
  onChangeTheme: (theme: ThemeMode) => void;
  onLogin: (
    username: string,
    password: string,
    rememberMe: boolean,
    loginAs: UserRole
  ) => Promise<AuthActionResult>;
  onSetupAdmin: (username: string, password: string, rememberMe: boolean) => Promise<AuthActionResult>;
}

export function AdminLoginView({
  shopName,
  lang,
  theme,
  configured,
  usernameHint,
  staffCount,
  onChangeLanguage,
  onChangeTheme,
  onLogin,
  onSetupAdmin,
}: AdminLoginViewProps) {
  const [loginAs, setLoginAs] = useState<UserRole>('admin');
  const [username, setUsername] = useState(usernameHint || 'admin');
  const [usernameEdited, setUsernameEdited] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (loginAs === 'admin' && !usernameEdited && usernameHint) {
      setUsername(usernameHint);
    }
  }, [usernameHint, usernameEdited, loginAs]);

  const handleSelectRole = (nextRole: UserRole) => {
    setLoginAs(nextRole);
    setErrorMsg('');
    setPassword('');
    setUsernameEdited(false);
    setUsername(nextRole === 'admin' ? usernameHint || 'admin' : '');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanUser = username.trim();
    if (cleanUser.length < 2) {
      setErrorMsg(
        lang === 'bn'
          ? 'ইউজারনেম কমপক্ষে ২ অক্ষরের হতে হবে।'
          : 'Username must be at least 2 characters.'
      );
      return;
    }

    if (password.length < 6 && !configured) {
      setErrorMsg(
        lang === 'bn'
          ? 'নিরাপত্তার জন্য কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন।'
          : 'Password must be at least 6 characters.'
      );
      return;
    }

    if (!configured && password !== confirmPassword) {
      setErrorMsg(
        lang === 'bn'
          ? 'দুইবার লেখা পাসওয়ার্ড মিলছে না।'
          : 'Passwords do not match.'
      );
      return;
    }

    setSubmitting(true);
    const result = configured
      ? await onLogin(cleanUser, password, rememberMe, loginAs)
      : await onSetupAdmin(cleanUser, password, rememberMe);
    setSubmitting(false);

    if (!result.ok) {
      setErrorMsg(
        result.error ||
          (lang === 'bn'
            ? 'ইউজারনেম বা পাসওয়ার্ড সঠিক নয়।'
            : 'Invalid username or password.')
      );
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md space-y-5">
        {/* Brand, Theme & Language Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600 text-white shrink-0">
              <Store className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <p className="font-display text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                AmarDokan
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{shopName}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 p-1">
              <button
                type="button"
                onClick={() => onChangeTheme('dark')}
                aria-label="Dark mode"
                className={`rounded-md p-1.5 text-xs font-medium transition-colors ${
                  theme === 'dark'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                <Moon className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onChangeTheme('light')}
                aria-label="Light mode"
                className={`rounded-md p-1.5 text-xs font-medium transition-colors ${
                  theme === 'light'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                <Sun className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 p-1">
              {(['bn', 'en'] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => onChangeLanguage(l)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    lang === l
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  {l === 'bn' ? 'বাংলা' : 'English'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Auth Card */}
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-7 space-y-5"
        >
          {configured && (
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
              <button
                type="button"
                onClick={() => handleSelectRole('admin')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-semibold transition-colors ${
                  loginAs === 'admin'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                <Lock className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                {lang === 'bn' ? 'মালিক / অ্যাডমিন' : 'Owner / Admin'}
              </button>
              <button
                type="button"
                onClick={() => handleSelectRole('staff')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-semibold transition-colors ${
                  loginAs === 'staff'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                <Users className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                {lang === 'bn' ? 'স্টাফ' : 'Staff'}
              </button>
            </div>
          )}

          <div className="space-y-1">
            <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
              {!configured ? (
                <ShieldCheck className="h-4 w-4 shrink-0" />
              ) : loginAs === 'staff' ? (
                <Users className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
              ) : (
                <Lock className="h-4 w-4 shrink-0" />
              )}
              <span className="text-xs font-semibold">
                {!configured
                  ? lang === 'bn'
                    ? 'প্রথমবার অ্যাডমিন সেটআপ'
                    : 'First-Time Admin Setup'
                  : loginAs === 'staff'
                    ? lang === 'bn'
                      ? 'স্টাফ অ্যাক্সেস'
                      : 'Staff Access'
                    : lang === 'bn'
                      ? 'অ্যাডমিন প্যানেল'
                      : 'Admin Access'}
              </span>
            </div>
            <h1 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
              {!configured
                ? lang === 'bn'
                  ? 'অ্যাডমিন অ্যাকাউন্ট তৈরি করুন'
                  : 'Create Admin Account'
                : loginAs === 'staff'
                  ? lang === 'bn'
                    ? 'স্টাফ লগইন'
                    : 'Staff Sign In'
                  : lang === 'bn'
                    ? 'দোকান ম্যানেজমেন্ট লগইন'
                    : 'Sign in to AmarDokan'}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {!configured
                ? lang === 'bn'
                  ? 'আপনার দোকানের হিসাব সুরক্ষিত রাখতে একটি অ্যাডমিন ইউজারনেম ও পাসওয়ার্ড সেট করুন।'
                  : 'Set your store admin username and password to protect access to your shop ledger.'
                : loginAs === 'staff'
                  ? lang === 'bn'
                    ? 'বিক্রি, বাকি খাতা ও স্টক দেখার জন্য স্টাফ ইউজারনেম ও পাসওয়ার্ড দিয়ে লগইন করুন।'
                    : 'Sign in with your staff credentials for POS billing, Baki Khata, and stock lookup.'
                  : lang === 'bn'
                    ? 'বিক্রি, বাকি খাতা, স্টক ও লাভ-ক্ষতির পূর্ণ হিসাব দেখতে অ্যাডমিন তথ্য দিয়ে লগইন করুন।'
                    : 'Enter your admin credentials to access POS, Baki Khata, inventory, and reports.'}
            </p>
          </div>

          {configured && loginAs === 'staff' && staffCount === 0 && (
            <div className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
              {lang === 'bn'
                ? 'এখনো কোনো স্টাফ অ্যাকাউন্ট তৈরি করা হয়নি। মালিক অ্যাডমিন লগইন করে সেটিংস থেকে স্টাফ অ্যাকাউন্ট তৈরি করতে পারবেন।'
                : 'No staff accounts exist yet. The shop owner can create staff accounts from Settings.'}
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-300"
            >
              {errorMsg}
            </div>
          )}

          <div className="space-y-4 text-xs">
            <div>
              <label htmlFor="admin-username" className="block font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                {loginAs === 'staff' && configured
                  ? lang === 'bn'
                    ? 'স্টাফ ইউজারনেম'
                    : 'Staff Username'
                  : lang === 'bn'
                    ? 'অ্যাডমিন ইউজারনেম'
                    : 'Admin Username'}
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 dark:text-slate-500" />
                <input
                  id="admin-username"
                  type="text"
                  required
                  autoComplete="username"
                  value={username}
                  onChange={(e) => {
                    setUsernameEdited(true);
                    setUsername(e.target.value);
                  }}
                  placeholder={loginAs === 'staff' && configured ? 'staff1' : 'admin'}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 pl-9 pr-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-600 dark:focus:border-emerald-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="admin-password" className="block font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                {lang === 'bn' ? 'পাসওয়ার্ড' : 'Password'}
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 dark:text-slate-500" />
                <input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={configured ? 1 : 6}
                  autoComplete={configured ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    configured
                      ? lang === 'bn'
                        ? 'আপনার পাসওয়ার্ড লিখুন'
                        : 'Enter password'
                      : lang === 'bn'
                        ? 'কমপক্ষে ৬ অক্ষর'
                        : 'Minimum 6 characters'
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 pl-9 pr-10 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-600 dark:focus:border-emerald-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {!configured && (
              <div>
                <label
                  htmlFor="admin-confirm-password"
                  className="block font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  {lang === 'bn' ? 'পুনরায় পাসওয়ার্ড লিখুন' : 'Confirm Password'}
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 dark:text-slate-500" />
                  <input
                    id="admin-confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder={lang === 'bn' ? 'একই পাসওয়ার্ড লিখুন' : 'Re-enter password'}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 pl-9 pr-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-600 dark:focus:border-emerald-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none"
                  />
                </div>
              </div>
            )}

            <label
              htmlFor="admin-remember-me"
              className="flex items-start gap-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 px-3 py-2.5 cursor-pointer select-none"
            >
              <input
                id="admin-remember-me"
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-emerald-600 focus:ring-emerald-500"
              />
              <span className="text-xs leading-snug">
                <span className="block font-semibold text-slate-800 dark:text-slate-200">
                  {lang === 'bn' ? 'লগইন সেভ রাখুন (৩০ দিন)' : 'Save login (30 days)'}
                </span>
                <span className="block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {lang === 'bn'
                    ? 'পেজ রিলোড বা ব্রাউজার বন্ধ করলেও লগইন থাকবে'
                    : 'Stay signed in across page reloads and browser restarts'}
                </span>
              </span>
            </label>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 transition-colors"
          >
            {submitting
              ? lang === 'bn'
                ? 'যাচাই করা হচ্ছে...'
                : 'Verifying...'
              : !configured
                ? lang === 'bn'
                  ? 'অ্যাডমিন সেটআপ সম্পন্ন করুন'
                  : 'Complete Admin Setup'
                : loginAs === 'staff'
                  ? lang === 'bn'
                    ? 'স্টাফ হিসেবে লগইন করুন'
                    : 'Sign In as Staff'
                  : lang === 'bn'
                    ? 'অ্যাডমিন লগইন করুন'
                    : 'Sign In as Admin'}
          </button>

          {configured && loginAs === 'admin' && (
            <p className="text-[11px] text-center text-slate-500 dark:text-slate-400 leading-relaxed">
              {lang === 'bn'
                ? 'লগইনের পর সেটিংস (Settings) থেকে ইউজারনেম, পাসওয়ার্ড ও স্টাফ অ্যাকাউন্ট পরিচালনা করতে পারবেন।'
                : 'Once signed in, manage credentials and staff accounts from Settings.'}
            </p>
          )}
        </form>
      </div>
    </div>
  );
}
