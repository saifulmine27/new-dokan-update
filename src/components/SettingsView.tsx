import { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Download,
  Eye,
  EyeOff,
  FolderArchive,
  KeyRound,
  LogOut,
  Moon,
  RotateCcw,
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import { AppState, Language, ShopSettings, ThemeMode } from '../types/store';
import { AuthActionResult, StaffAccount } from '../hooks/useAdminAuth';

interface SettingsViewProps {
  state: AppState;
  adminUsername: string;
  envManaged: boolean;
  staffList: StaffAccount[];
  onUpdateSettings: (next: Partial<ShopSettings>) => void;
  onImportBackup: (rawJson: string) => boolean;
  onResetDemo: () => void;
  onClearAll: () => void;
  onChangePassword: (
    currentPassword: string,
    newPassword: string,
    newUsername?: string
  ) => Promise<AuthActionResult>;
  onFetchStaff: () => Promise<void>;
  onCreateStaff: (displayName: string, username: string, password: string) => Promise<AuthActionResult>;
  onResetStaffPassword: (id: string, password: string) => Promise<AuthActionResult>;
  onToggleStaffActive: (id: string) => Promise<AuthActionResult>;
  onDeleteStaff: (id: string) => Promise<AuthActionResult>;
  onLogout: () => Promise<void>;
}

export function SettingsView({
  state,
  adminUsername,
  envManaged,
  staffList,
  onUpdateSettings,
  onImportBackup,
  onResetDemo,
  onClearAll,
  onChangePassword,
  onFetchStaff,
  onCreateStaff,
  onResetStaffPassword,
  onToggleStaffActive,
  onDeleteStaff,
  onLogout,
}: SettingsViewProps) {
  const lang = state.settings.language;
  const [form, setForm] = useState<ShopSettings>(state.settings);
  const [savedNotice, setSavedNotice] = useState(false);
  const [backupNotice, setBackupNotice] = useState('');
  const [zipDownloading, setZipDownloading] = useState(false);
  const [confirmMode, setConfirmMode] = useState<'reset' | 'clear' | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [newAdminUser, setNewAdminUser] = useState(adminUsername);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showAuthPasswords, setShowAuthPasswords] = useState(false);
  const [authNotice, setAuthNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [authSaving, setAuthSaving] = useState(false);
  const [securityOpen, setSecurityOpen] = useState(false);

  const [staffDisplayName, setStaffDisplayName] = useState('');
  const [staffUsername, setStaffUsername] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [showStaffPass, setShowStaffPass] = useState(false);
  const [staffSaving, setStaffSaving] = useState(false);
  const [staffNotice, setStaffNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [resetTargetId, setResetTargetId] = useState<string | null>(null);
  const [resetPasswordVal, setResetPasswordVal] = useState('');
  const [resetSaving, setResetSaving] = useState(false);
  const [confirmDeleteStaffId, setConfirmDeleteStaffId] = useState<string | null>(null);

  useEffect(() => {
    setNewAdminUser(adminUsername);
  }, [adminUsername]);

  useEffect(() => {
    void onFetchStaff();
  }, [onFetchStaff]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSettings(form);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  const handleDownloadBackup = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `amardokan-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setBackupNotice(
      lang === 'bn' ? 'সম্পূর্ণ ব্যাকআপ ফাইল ডাউনলোড হয়েছে।' : 'Backup JSON downloaded.'
    );
  };

  const handleDownloadSourceZip = async () => {
    setZipDownloading(true);
    setBackupNotice('');
    try {
      const res = await fetch('/api/admin/download-source', {
        credentials: 'include',
        cache: 'no-store',
      });
      if (!res.ok) {
        setBackupNotice(
          lang === 'bn'
            ? 'সোর্স ফাইল ডাউনলোড করতে পারেনি। অনুগ্রহ করে অ্যাডমিন হিসেবে লগইন করুন।'
            : 'Could not download source archive. Please ensure you are signed in as admin.'
        );
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'amardokan-web-app.zip';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setBackupNotice(
        lang === 'bn'
          ? 'সম্পূর্ণ ওয়েব অ্যাপের সোর্স কোড (.zip) ডাউনলোড শুরু হয়েছে।'
          : 'Full web app source code (.zip) downloaded.'
      );
    } catch {
      setBackupNotice(
        lang === 'bn' ? 'ডাউনলোডে সমস্যা হয়েছে।' : 'Failed to download source zip.'
      );
    } finally {
      setZipDownloading(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const ok = onImportBackup(text);
      setBackupNotice(
        ok
          ? lang === 'bn'
            ? 'ব্যাকআপ থেকে সকল ডাটা সফলভাবে রিস্টোর হয়েছে!'
            : 'Backup restored successfully!'
          : lang === 'bn'
            ? 'সঠিক ব্যাকআপ ফাইল নয়।'
            : 'Invalid backup file format.'
      );
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="max-w-3xl space-y-6">
      {/* Shop Profile Form */}
      <form
        onSubmit={handleSave}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {lang === 'bn' ? 'দোকানের তথ্য ও রসিদ সেটিংস' : 'Shop Profile & Receipt Settings'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {lang === 'bn'
                ? 'এই তথ্যগুলো ক্যাশ মেমো এবং ড্যাশবোর্ডে দেখাবে'
                : 'Displayed on printed cash memos and workspace header'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
              {(['dark', 'light'] as ThemeMode[]).map((mode) => {
                const activeTheme = (state.settings.theme === 'light' ? 'light' : 'dark') === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => {
                      setForm((f) => ({ ...f, theme: mode }));
                      onUpdateSettings({ theme: mode });
                    }}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                      activeTheme
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                    }`}
                  >
                    {mode === 'dark' ? <Moon className="h-3 w-3" /> : <Sun className="h-3 w-3" />}
                    {mode === 'dark'
                      ? lang === 'bn'
                        ? 'ডার্ক'
                        : 'Dark'
                      : lang === 'bn'
                        ? 'লাইট'
                        : 'Light'}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
              {(['bn', 'en'] as Language[]).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => {
                    setForm((f) => ({ ...f, language: l }));
                    onUpdateSettings({ language: l });
                  }}
                  className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                    form.language === l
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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block text-slate-600 dark:text-slate-400 mb-1">
              {lang === 'bn' ? 'দোকানের নাম' : 'Shop Name'}
            </label>
            <input
              type="text"
              required
              value={form.shopName}
              onChange={(e) => setForm({ ...form, shopName: e.target.value })}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-slate-600 dark:text-slate-400 mb-1">
              {lang === 'bn' ? 'মালিকের নাম' : 'Owner Name'}
            </label>
            <input
              type="text"
              value={form.ownerName}
              onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-slate-600 dark:text-slate-400 mb-1">
              {lang === 'bn' ? 'মোবাইল নম্বর' : 'Phone'}
            </label>
            <input
              type="text"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 px-3 py-2 text-sm font-mono-num text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-slate-600 dark:text-slate-400 mb-1">
              {lang === 'bn' ? 'দৈনিক শুরুর ক্যাশ (৳)' : 'Default Opening Cash (৳)'}
            </label>
            <input
              type="number"
              min="0"
              value={form.openingCash}
              onChange={(e) => setForm({ ...form, openingCash: parseFloat(e.target.value) || 0 })}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 px-3 py-2 text-sm font-mono-num text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-slate-600 dark:text-slate-400 mb-1">
              {lang === 'bn' ? 'দোকানের ঠিকানা' : 'Shop Address'}
            </label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-slate-600 dark:text-slate-400 mb-1">
              {lang === 'bn' ? 'মেমোর নিচের লেখা (Footer Note)' : 'Receipt Footer Note'}
            </label>
            <input
              type="text"
              value={form.receiptFooter}
              onChange={(e) => setForm({ ...form, receiptFooter: e.target.value })}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex items-center justify-between pt-2">
          <div className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
            {savedNotice && (
              <span className="inline-flex items-center gap-1">
                <Check className="h-3.5 w-3.5" />
                {lang === 'bn' ? 'সেটিংস সেভ হয়েছে' : 'Settings saved'}
              </span>
            )}
          </div>
          <button
            type="submit"
            className="rounded-lg bg-emerald-600 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors"
          >
            {lang === 'bn' ? 'তথ্য সেভ করুন' : 'Save Settings'}
          </button>
        </div>
      </form>

      {/* Admin Security & Session */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setSecurityOpen((prev) => !prev)}
            aria-expanded={securityOpen}
            className="flex flex-1 min-w-0 items-center justify-between gap-3 text-left rounded-lg py-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="mt-0.5 flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 shrink-0">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {lang === 'bn' ? 'অ্যাডমিন অ্যাকাউন্ট ও নিরাপত্তা' : 'Admin Account & Security'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                  {lang === 'bn' ? 'বর্তমান লগইন:' : 'Signed in as:'}{' '}
                  <span className="font-semibold text-slate-800 dark:text-slate-200">{adminUsername}</span>
                  {' · '}
                  <span className="text-emerald-700 dark:text-emerald-400">
                    {securityOpen
                      ? lang === 'bn'
                        ? 'বন্ধ করতে ক্লিক করুন'
                        : 'Click to collapse'
                      : lang === 'bn'
                        ? 'পাসওয়ার্ড পরিবর্তনের জন্য ট্যাপ করুন'
                        : 'Tap to change password'}
                  </span>
                </p>
              </div>
            </div>
            <ChevronDown
              className={`h-4 w-4 text-slate-400 dark:text-slate-500 shrink-0 transition-transform duration-200 ${
                securityOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          <button
            type="button"
            onClick={() => void onLogout()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
          >
            <LogOut className="h-3.5 w-3.5" />
            {lang === 'bn' ? 'লগআউট করুন' : 'Sign Out'}
          </button>
        </div>

        {securityOpen && (
          <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800">
            {envManaged ? (
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {lang === 'bn'
                  ? 'অ্যাডমিন পাসকোড সার্ভার এনভায়রনমেন্ট সেটিংস (ADMIN_PASSCODE) থেকে নিয়ন্ত্রিত হচ্ছে।'
                  : 'Admin credentials are managed via server environment settings (ADMIN_PASSCODE).'}
              </p>
            ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setAuthNotice(null);
              if (newPassword.length < 6) {
                setAuthNotice({
                  type: 'err',
                  text:
                    lang === 'bn'
                      ? 'নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।'
                      : 'New password must be at least 6 characters.',
                });
                return;
              }
              if (newPassword !== confirmPassword) {
                setAuthNotice({
                  type: 'err',
                  text:
                    lang === 'bn'
                      ? 'নতুন পাসওয়ার্ড দুটি মিলছে না।'
                      : 'New passwords do not match.',
                });
                return;
              }
              setAuthSaving(true);
              const res = await onChangePassword(currentPassword, newPassword, newAdminUser);
              setAuthSaving(false);
              if (res.ok) {
                setCurrentPassword('');
                setNewPassword('');
                setConfirmPassword('');
                setAuthNotice({
                  type: 'ok',
                  text:
                    lang === 'bn'
                      ? 'অ্যাডমিন পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে।'
                      : 'Admin credentials updated successfully.',
                });
              } else {
                setAuthNotice({
                  type: 'err',
                  text:
                    res.error ||
                    (lang === 'bn'
                      ? 'পাসওয়ার্ড পরিবর্তন করা যায়নি।'
                      : 'Could not update credentials.'),
                });
              }
            }}
            className="space-y-3 text-xs"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'bn' ? 'অ্যাডমিন ইউজারনেম' : 'Admin Username'}
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={newAdminUser}
                  onChange={(e) => setNewAdminUser(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-slate-600 dark:text-slate-400">
                    {lang === 'bn' ? 'বর্তমান পাসওয়ার্ড' : 'Current Password'}
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowAuthPasswords((v) => !v)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                  >
                    {showAuthPasswords ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    {showAuthPasswords
                      ? lang === 'bn'
                        ? 'লুকান'
                        : 'Hide'
                      : lang === 'bn'
                        ? 'দেখুন'
                        : 'Show'}
                  </button>
                </div>
                <input
                  type={showAuthPasswords ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'bn' ? 'নতুন পাসওয়ার্ড' : 'New Password'}
                </label>
                <input
                  type={showAuthPasswords ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1">
                  {lang === 'bn' ? 'নতুন পাসওয়ার্ড নিশ্চিত করুন' : 'Confirm New Password'}
                </label>
                <input
                  type={showAuthPasswords ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div>
                {authNotice && (
                  <p
                    className={`font-medium ${
                      authNotice.type === 'ok'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {authNotice.text}
                  </p>
                )}
              </div>
              <button
                type="submit"
                disabled={authSaving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 px-4 py-2 text-xs font-semibold text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <KeyRound className="h-3.5 w-3.5" />
                {lang === 'bn' ? 'পাসওয়ার্ড আপডেট করুন' : 'Update Password'}
              </button>
            </div>
          </form>
            )}
          </div>
        )}
      </div>

      {/* Staff Accounts Management */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="flex items-start gap-2.5">
            <div className="mt-0.5 flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 shrink-0">
              <Users className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {lang === 'bn' ? 'স্টাফ অ্যাকাউন্ট ও আলাদা লগইন' : 'Staff Accounts & Role Access'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                {lang === 'bn'
                  ? 'স্টাফ শুধু ড্যাশবোর্ড, বিক্রি, বাকি খাতা ও স্টক দেখতে পারবে। লাভ-ক্ষতি, কেনা দাম, রিপোর্ট, খরচ বা সেটিংস দেখতে পারবে না।'
                  : 'Staff can only access Dashboard, POS Sales, Baki Khata, and Stock view. Profit/loss, buy prices, expenses, suppliers, reports, and settings stay hidden.'}
              </p>
            </div>
          </div>
          <span className="text-xs font-mono-num font-semibold text-slate-600 dark:text-slate-300 shrink-0">
            {lang === 'bn' ? `মোট স্টাফ: ${staffList.length}` : `Total: ${staffList.length}`}
          </span>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setStaffNotice(null);
            if (staffUsername.trim().length < 2) {
              setStaffNotice({
                type: 'err',
                text:
                  lang === 'bn'
                    ? 'ইউজারনেম কমপক্ষে ২ অক্ষরের হতে হবে।'
                    : 'Username must be at least 2 characters.',
              });
              return;
            }
            if (staffPassword.length < 6) {
              setStaffNotice({
                type: 'err',
                text:
                  lang === 'bn'
                    ? 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।'
                    : 'Password must be at least 6 characters.',
              });
              return;
            }
            setStaffSaving(true);
            const res = await onCreateStaff(
              staffDisplayName.trim(),
              staffUsername.trim(),
              staffPassword
            );
            setStaffSaving(false);
            if (res.ok) {
              setStaffDisplayName('');
              setStaffUsername('');
              setStaffPassword('');
              setStaffNotice({
                type: 'ok',
                text:
                  lang === 'bn'
                    ? 'নতুন স্টাফ অ্যাকাউন্ট তৈরি হয়েছে।'
                    : 'Staff account created successfully.',
              });
            } else {
              setStaffNotice({
                type: 'err',
                text:
                  res.error ||
                  (lang === 'bn'
                    ? 'স্টাফ অ্যাকাউন্ট তৈরি করা যায়নি।'
                    : 'Could not create staff account.'),
              });
            }
          }}
          className="space-y-3 text-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-slate-600 dark:text-slate-400 mb-1">
                {lang === 'bn' ? 'স্টাফের নাম' : 'Staff Name'}
              </label>
              <input
                type="text"
                placeholder={lang === 'bn' ? 'যেমন: করিম' : 'e.g. Karim'}
                value={staffDisplayName}
                onChange={(e) => setStaffDisplayName(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-slate-600 dark:text-slate-400 mb-1">
                {lang === 'bn' ? 'লগইন ইউজারনেম' : 'Login Username'}
              </label>
              <input
                type="text"
                required
                minLength={2}
                placeholder={lang === 'bn' ? 'যেমন: karim1' : 'e.g. karim1'}
                value={staffUsername}
                onChange={(e) => setStaffUsername(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-slate-600 dark:text-slate-400">
                  {lang === 'bn' ? 'পাসওয়ার্ড' : 'Password'}
                </label>
                <button
                  type="button"
                  onClick={() => setShowStaffPass((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                >
                  {showStaffPass ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  {showStaffPass ? (lang === 'bn' ? 'লুকান' : 'Hide') : lang === 'bn' ? 'দেখুন' : 'Show'}
                </button>
              </div>
              <input
                type={showStaffPass ? 'text' : 'password'}
                required
                minLength={6}
                autoComplete="new-password"
                placeholder={lang === 'bn' ? 'কমপক্ষে ৬ অক্ষর' : 'Min 6 chars'}
                value={staffPassword}
                onChange={(e) => setStaffPassword(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div>
              {staffNotice && (
                <p
                  className={`font-medium ${
                    staffNotice.type === 'ok'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-red-600 dark:text-red-400'
                  }`}
                >
                  {staffNotice.text}
                </p>
              )}
            </div>
            <button
              type="submit"
              disabled={staffSaving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <UserPlus className="h-3.5 w-3.5" />
              {lang === 'bn' ? 'স্টাফ যোগ করুন' : 'Add Staff'}
            </button>
          </div>
        </form>

        {staffList.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-200 dark:border-slate-800 px-4 py-5 text-center text-xs text-slate-500 dark:text-slate-400">
            {lang === 'bn'
              ? 'এখনো কোনো স্টাফ অ্যাকাউন্ট তৈরি করা হয়নি।'
              : 'No staff accounts created yet.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
            {staffList.map((staff) => (
              <div key={staff.id} className="py-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {staff.displayName}
                      </span>
                      <span
                        className={`text-[11px] font-semibold ${
                          staff.active
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        • {staff.active ? (lang === 'bn' ? 'সক্রিয়' : 'Active') : lang === 'bn' ? 'বন্ধ' : 'Disabled'}
                      </span>
                    </div>
                    <p className="text-xs font-mono-num text-slate-500 dark:text-slate-400">
                      @{staff.username}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDeleteStaffId(null);
                        if (resetTargetId === staff.id) {
                          setResetTargetId(null);
                          setResetPasswordVal('');
                        } else {
                          setResetTargetId(staff.id);
                          setResetPasswordVal('');
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"
                    >
                      <KeyRound className="h-3 w-3" />
                      {lang === 'bn' ? 'পাসওয়ার্ড রিসেট' : 'Reset Password'}
                    </button>

                    <button
                      type="button"
                      onClick={async () => {
                        setStaffNotice(null);
                        const res = await onToggleStaffActive(staff.id);
                        if (!res.ok) {
                          setStaffNotice({
                            type: 'err',
                            text: res.error || (lang === 'bn' ? 'স্ট্যাটাস পরিবর্তন হয়নি।' : 'Failed to update status.'),
                          });
                        }
                      }}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                        staff.active
                          ? 'border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-950/50'
                          : 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/50'
                      }`}
                    >
                      {staff.active
                        ? lang === 'bn'
                          ? 'বন্ধ করুন'
                          : 'Disable'
                        : lang === 'bn'
                          ? 'চালু করুন'
                          : 'Enable'}
                    </button>

                    {confirmDeleteStaffId === staff.id ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            setStaffNotice(null);
                            const res = await onDeleteStaff(staff.id);
                            setConfirmDeleteStaffId(null);
                            if (res.ok) {
                              setStaffNotice({
                                type: 'ok',
                                text: lang === 'bn' ? 'স্টাফ অ্যাকাউন্ট মুছে ফেলা হয়েছে।' : 'Staff account deleted.',
                              });
                            } else {
                              setStaffNotice({
                                type: 'err',
                                text: res.error || (lang === 'bn' ? 'মুছে ফেলা যায়নি।' : 'Delete failed.'),
                              });
                            }
                          }}
                          className="rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                        >
                          {lang === 'bn' ? 'নিশ্চিত মুছুন' : 'Confirm'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteStaffId(null)}
                          className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        aria-label="Delete staff account"
                        onClick={() => {
                          setResetTargetId(null);
                          setConfirmDeleteStaffId(staff.id);
                        }}
                        className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 p-1.5 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-950/70"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {resetTargetId === staff.id && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setStaffNotice(null);
                      if (resetPasswordVal.length < 6) {
                        setStaffNotice({
                          type: 'err',
                          text:
                            lang === 'bn'
                              ? 'নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।'
                              : 'New password must be at least 6 characters.',
                        });
                        return;
                      }
                      setResetSaving(true);
                      const res = await onResetStaffPassword(staff.id, resetPasswordVal);
                      setResetSaving(false);
                      if (res.ok) {
                        setResetTargetId(null);
                        setResetPasswordVal('');
                        setStaffNotice({
                          type: 'ok',
                          text:
                            lang === 'bn'
                              ? `${staff.displayName}-এর পাসওয়ার্ড রিসেট হয়েছে।`
                              : `Password updated for ${staff.displayName}.`,
                        });
                      } else {
                        setStaffNotice({
                          type: 'err',
                          text:
                            res.error ||
                            (lang === 'bn' ? 'পাসওয়ার্ড রিসেট হয়নি।' : 'Password reset failed.'),
                        });
                      }
                    }}
                    className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 p-2.5 text-xs"
                  >
                    <input
                      type="text"
                      required
                      minLength={6}
                      placeholder={
                        lang === 'bn' ? 'নতুন পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)' : 'New password (min 6 chars)'
                      }
                      value={resetPasswordVal}
                      onChange={(e) => setResetPasswordVal(e.target.value)}
                      className="flex-1 min-w-[180px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:border-emerald-600 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={resetSaving}
                      className="rounded-lg bg-slate-900 dark:bg-slate-100 px-3 py-1.5 text-xs font-semibold text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white disabled:opacity-60"
                    >
                      {lang === 'bn' ? 'সেভ করুন' : 'Save'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setResetTargetId(null);
                        setResetPasswordVal('');
                      }}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800"
                    >
                      {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                    </button>
                  </form>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Backup & Data Management */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {lang === 'bn' ? 'ডাটা ব্যাকআপ ও রিস্টোর' : 'Data Backup & Restore'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {lang === 'bn'
              ? 'আপনার দোকানের সব হিসাব ব্রাউজারে সেভ থাকে। নিরাপদ রাখতে JSON ব্যাকআপ ডাউনলোড করে রাখতে পারেন।'
              : 'All store records persist locally in your browser. Download a JSON backup anytime for safekeeping.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={zipDownloading}
            onClick={() => void handleDownloadSourceZip()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            <FolderArchive className="h-3.5 w-3.5" />
            {zipDownloading
              ? lang === 'bn'
                ? 'জিপ তৈরি হচ্ছে...'
                : 'Preparing ZIP...'
              : lang === 'bn'
                ? 'ফুল ওয়েব অ্যাপ (.zip)'
                : 'Download App (.zip)'}
          </button>

          <button
            type="button"
            onClick={handleDownloadBackup}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 px-4 py-2 text-xs font-semibold text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white"
          >
            <Download className="h-3.5 w-3.5" />
            {lang === 'bn' ? 'ব্যাকআপ ডাউনলোড (.json)' : 'Download Backup (.json)'}
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"
          >
            <Upload className="h-3.5 w-3.5" />
            {lang === 'bn' ? 'ব্যাকআপ রিস্টোর করুন' : 'Restore Backup'}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileUpload}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => setConfirmMode('reset')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {lang === 'bn' ? 'ডেমো ডাটা রিসেট' : 'Reset Demo Data'}
          </button>

          <button
            type="button"
            onClick={() => setConfirmMode('clear')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-2 text-xs font-medium text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-950/70"
          >
            <Trash2 className="h-3.5 w-3.5" />
            {lang === 'bn' ? 'সব ডাটা মুছে নতুন শুরু' : 'Start Empty Shop'}
          </button>
        </div>

        {backupNotice && (
          <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">{backupNotice}</p>
        )}
      </div>

      {/* Confirmation Dialog */}
      {confirmMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-lg">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {confirmMode === 'reset'
                ? lang === 'bn'
                  ? 'ডেমো ডাটায় ফিরে যাবেন?'
                  : 'Reset to Demo Data?'
                : lang === 'bn'
                  ? 'সব ডাটা মুছে ফেলবেন?'
                  : 'Clear All Store Data?'}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {confirmMode === 'reset'
                ? lang === 'bn'
                  ? 'বর্তমান সকল এন্ট্রি মুছে শুরুতে থাকা স্যাম্পল মুদি দোকানের ডাটা লোড হবে।'
                  : 'This replaces current data with the starter Bangladeshi store dataset.'
                : lang === 'bn'
                  ? 'সকল পণ্য, বাকি খাতা, মেমো ও খরচ মুছে যাবে এবং আপনি নিজের দোকানের নতুন এন্ট্রি শুরু করতে পারবেন।'
                  : 'All products, Baki Khata, memos, and expenses will be cleared for a fresh shop setup.'}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmMode(null)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {lang === 'bn' ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (confirmMode === 'reset') onResetDemo();
                  else onClearAll();
                  setConfirmMode(null);
                }}
                className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
              >
                {lang === 'bn' ? 'নিশ্চিত করুন' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
