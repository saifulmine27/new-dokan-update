import { useEffect, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Package,
  Plus,
  Receipt,
  Settings,
  ShoppingCart,
  Store,
  Sun,
  Truck,
  X,
} from 'lucide-react';
import { NavTab, SaleInvoice } from './types/store';
import { useShopStore } from './hooks/useShopStore';
import { useAdminAuth } from './hooks/useAdminAuth';
import { t } from './i18n/translations';
import { DashboardView } from './components/DashboardView';
import { PosView } from './components/PosView';
import { BakiKhataView } from './components/BakiKhataView';
import { InventoryView } from './components/InventoryView';
import { SuppliersView } from './components/SuppliersView';
import { ExpensesCashView } from './components/ExpensesCashView';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';
import { ReceiptModal } from './components/ReceiptModal';
import { AdminLoginView } from './components/AdminLoginView';

const STAFF_ALLOWED_TABS: NavTab[] = ['dashboard', 'pos', 'baki', 'inventory'];

export default function App() {
  const {
    state,
    theme,
    setLanguage,
    setTheme,
    updateSettings,
    completeSale,
    voidSale,
    addProduct,
    updateProduct,
    deleteProduct,
    restockProduct,
    addCategory,
    deleteCategory,
    addCustomer,
    collectBakiPayment,
    addDirectBaki,
    addSupplier,
    recordSupplierPurchase,
    paySupplierDue,
    addExpense,
    deleteExpense,
    importBackupState,
    resetToDemo,
    clearAllData,
  } = useShopStore();

  const auth = useAdminAuth();

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [receiptInvoice, setReceiptInvoice] = useState<SaleInvoice | null>(null);

  const lang = state.settings.language;
  const dict = t(lang);
  const isStaff = auth.authenticated && auth.role === 'staff';

  useEffect(() => {
    if (isStaff && !STAFF_ALLOWED_TABS.includes(activeTab)) {
      setActiveTab('dashboard');
    }
  }, [isStaff, activeTab]);

  if (auth.loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4">
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 py-4">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-emerald-600 dark:border-emerald-500 border-t-transparent" />
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
            {lang === 'bn' ? 'অ্যাকাউন্ট যাচাই করা হচ্ছে...' : 'Checking session...'}
          </span>
        </div>
      </div>
    );
  }

  if (!auth.authenticated) {
    return (
      <AdminLoginView
        shopName={state.settings.shopName}
        lang={lang}
        theme={theme}
        configured={auth.configured}
        usernameHint={auth.usernameHint}
        staffCount={auth.staffCount}
        onChangeLanguage={setLanguage}
        onChangeTheme={setTheme}
        onLogin={auth.login}
        onSetupAdmin={auth.setupAdmin}
      />
    );
  }

  const allNavItems: Array<{ id: NavTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'dashboard', label: dict.nav.dashboard, icon: LayoutDashboard },
    { id: 'pos', label: dict.nav.pos, icon: ShoppingCart },
    { id: 'baki', label: dict.nav.baki, icon: BookOpen },
    { id: 'inventory', label: dict.nav.inventory, icon: Package },
    { id: 'suppliers', label: dict.nav.suppliers, icon: Truck },
    { id: 'expenses', label: dict.nav.expenses, icon: Receipt },
    { id: 'reports', label: dict.nav.reports, icon: BarChart3 },
    { id: 'settings', label: dict.nav.settings, icon: Settings },
  ];

  const navItems = isStaff
    ? allNavItems.filter((item) => STAFF_ALLOWED_TABS.includes(item.id))
    : allNavItems;

  const effectiveTab: NavTab =
    isStaff && !STAFF_ALLOWED_TABS.includes(activeTab) ? 'dashboard' : activeTab;

  const activeNavLabel = navItems.find((n) => n.id === effectiveTab)?.label || dict.nav.dashboard;

  const handleSelectTab = (tab: NavTab) => {
    if (isStaff && !STAFF_ALLOWED_TABS.includes(tab)) return;
    setActiveTab(tab);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="flex items-center gap-2.5 px-5 h-16 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white shrink-0">
            <Store className="h-4 w-4" />
          </div>
          <span className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 truncate">
            AmarDokan
          </span>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = effectiveTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectTab(item.id)}
                className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-emerald-50 text-emerald-800 font-semibold dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-400 dark:text-slate-500'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
              {state.settings.shopName}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
              {state.settings.ownerName} · {state.settings.phone}
            </p>
          </div>
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-md py-1 text-xs font-medium transition-colors ${
                theme === 'dark'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              <Moon className="h-3 w-3" />
              {lang === 'bn' ? 'ডার্ক' : 'Dark'}
            </button>
            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-md py-1 text-xs font-medium transition-colors ${
                theme === 'light'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              <Sun className="h-3 w-3" />
              {lang === 'bn' ? 'লাইট' : 'Light'}
            </button>
          </div>
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
            {(['bn', 'en'] as const).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setLanguage(l)}
                className={`flex-1 rounded-md py-1 text-xs font-medium transition-colors ${
                  lang === l
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {l === 'bn' ? 'বাংলা' : 'English'}
              </button>
            ))}
          </div>
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
              {isStaff ? (lang === 'bn' ? 'স্টাফ:' : 'Staff:') : lang === 'bn' ? 'অ্যাডমিন:' : 'Admin:'}{' '}
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                {auth.admin?.displayName || auth.admin?.username || 'admin'}
              </span>
            </span>
            <button
              type="button"
              onClick={() => void auth.logout()}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 whitespace-nowrap shrink-0"
            >
              <LogOut className="h-3 w-3" />
              {lang === 'bn' ? 'লগআউট' : 'Sign Out'}
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/70"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[80vw] bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col">
            <div className="flex items-center justify-between px-5 h-16 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white">
                  <Store className="h-4 w-4" />
                </div>
                <span className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  AmarDokan
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = effectiveTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectTab(item.id)}
                    className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-emerald-50 text-emerald-800 font-semibold dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="border-t border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
                <button
                  type="button"
                  onClick={() => setTheme('dark')}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-md py-1 text-xs font-medium ${
                    theme === 'dark'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Moon className="h-3 w-3" />
                  {lang === 'bn' ? 'ডার্ক' : 'Dark'}
                </button>
                <button
                  type="button"
                  onClick={() => setTheme('light')}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-md py-1 text-xs font-medium ${
                    theme === 'light'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Sun className="h-3 w-3" />
                  {lang === 'bn' ? 'লাইট' : 'Light'}
                </button>
              </div>
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
                {(['bn', 'en'] as const).map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => setLanguage(l)}
                    className={`flex-1 rounded-md py-1 text-xs font-medium ${
                      lang === l
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {l === 'bn' ? 'বাংলা' : 'English'}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                  {isStaff ? (lang === 'bn' ? 'স্টাফ:' : 'Staff:') : lang === 'bn' ? 'অ্যাডমিন:' : 'Admin:'}{' '}
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    {auth.admin?.displayName || auth.admin?.username || 'admin'}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    void auth.logout();
                  }}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 whitespace-nowrap shrink-0"
                >
                  <LogOut className="h-3 w-3" />
                  {lang === 'bn' ? 'লগআউট' : 'Sign Out'}
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar Contract: Breadcrumb left, 1 Primary CTA right */}
        <header className="sticky top-0 z-30 h-16 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="lg:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-400 dark:text-slate-500 truncate max-w-[200px]">
                {state.settings.shopName}
              </span>
              <span className="hidden sm:inline text-slate-300 dark:text-slate-700">/</span>
              <h1 className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                {activeNavLabel}
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab('pos')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            {dict.common.newSale}
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1400px] w-full mx-auto">
          {effectiveTab === 'dashboard' && (
            <DashboardView
              state={state}
              role={auth.role}
              onNavigate={handleSelectTab}
              onShowReceipt={setReceiptInvoice}
            />
          )}

          {effectiveTab === 'pos' && (
            <PosView
              products={state.products}
              categories={state.categories}
              customers={state.customers}
              lang={lang}
              onCompleteSale={completeSale}
              onShowReceipt={setReceiptInvoice}
            />
          )}

          {effectiveTab === 'baki' && (
            <BakiKhataView
              customers={state.customers}
              transactions={state.bakiTransactions}
              sales={state.sales}
              settings={state.settings}
              lang={lang}
              onAddCustomer={addCustomer}
              onCollectPayment={collectBakiPayment}
              onAddDirectBaki={addDirectBaki}
              onShowReceipt={setReceiptInvoice}
            />
          )}

          {effectiveTab === 'inventory' && (
            <InventoryView
              products={state.products}
              categories={state.categories}
              lang={lang}
              role={auth.role}
              onAddProduct={addProduct}
              onUpdateProduct={updateProduct}
              onDeleteProduct={deleteProduct}
              onRestockProduct={restockProduct}
              onAddCategory={addCategory}
              onDeleteCategory={deleteCategory}
            />
          )}

          {!isStaff && effectiveTab === 'suppliers' && (
            <SuppliersView
              suppliers={state.suppliers}
              transactions={state.supplierTransactions}
              lang={lang}
              onAddSupplier={addSupplier}
              onRecordPurchase={recordSupplierPurchase}
              onPayDue={paySupplierDue}
            />
          )}

          {!isStaff && effectiveTab === 'expenses' && (
            <ExpensesCashView
              state={state}
              onAddExpense={addExpense}
              onDeleteExpense={deleteExpense}
              onUpdateOpeningCash={(openingCash) => updateSettings({ openingCash })}
            />
          )}

          {!isStaff && effectiveTab === 'reports' && (
            <ReportsView
              state={state}
              onShowReceipt={setReceiptInvoice}
              onVoidSale={voidSale}
            />
          )}

          {!isStaff && effectiveTab === 'settings' && (
            <SettingsView
              state={state}
              adminUsername={auth.admin?.username || 'admin'}
              envManaged={auth.envManaged}
              staffList={auth.staffList}
              onUpdateSettings={updateSettings}
              onImportBackup={importBackupState}
              onResetDemo={resetToDemo}
              onClearAll={clearAllData}
              onChangePassword={auth.changePassword}
              onFetchStaff={auth.fetchStaffAccounts}
              onCreateStaff={auth.createStaffAccount}
              onResetStaffPassword={auth.resetStaffPassword}
              onToggleStaffActive={auth.toggleStaffActive}
              onDeleteStaff={auth.deleteStaffAccount}
              onLogout={auth.logout}
            />
          )}
        </main>
      </div>

      <ReceiptModal
        invoice={receiptInvoice}
        settings={state.settings}
        lang={lang}
        onClose={() => setReceiptInvoice(null)}
      />
    </div>
  );
}
