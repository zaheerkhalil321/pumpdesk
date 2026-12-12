'use client';

import { useSyncExternalStore } from 'react';

export interface CompanyDetails {
  companyName: string;
  legalBusinessName: string;
  phone: string;
  email: string;
  website: string;
  logoText: string;
  logoUrl?: string;
  streetAddress: string;
  suiteUnit: string;
  city: string;
  state: string;
  zipCode: string;
  country: string;
  useAddressOnInvoices: boolean;
  termsUrl: string;
}

export interface PricingService {
  id: string;
  name: string;
  rate: number;
  rateUnit: string;
  minimum: string;
  status: 'Active' | 'Inactive';
}

export interface AdditionalCharge {
  id: string;
  name: string;
  rate: number;
  unit: string;
  status: 'Active' | 'Inactive';
}

export interface OfficeAlertRule {
  id: string;
  alert: string;
  info: string;
  when: string;
  notify: string;
  channel: 'In-app + text' | 'In-app' | 'Text';
  enabled: boolean;
}

export interface InvoiceSettings {
  paymentTerms: string;
  stateTaxRate: string;
  invoiceNumberPrefix: string;
  billingContactEmail: string;
}

export interface PaymentSettings {
  remitChecksTo: string;
  acceptedPaymentMethods: string;
}

export interface SettingsState {
  company: CompanyDetails;
  services: PricingService[];
  charges: AdditionalCharge[];
  officeAlerts: OfficeAlertRule[];
  invoiceSettings: InvoiceSettings;
  paymentSettings: PaymentSettings;
}

export const INITIAL_SETTINGS: SettingsState = {
  company: {
    companyName: 'Midcoast Concrete Pumping',
    legalBusinessName: 'Midcoast Concrete Pumping LLC',
    phone: '(207) 555-0100',
    email: 'hello@midcoast.example',
    website: 'midcoastpumping.com',
    logoText: 'MC',
    streetAddress: '54 Montgomery Ave',
    suiteUnit: '',
    city: 'Warren',
    state: 'Maine',
    zipCode: '04864',
    country: 'United States',
    useAddressOnInvoices: true,
    termsUrl: '',
  },
  invoiceSettings: {
    paymentTerms: 'Net 30',
    stateTaxRate: '5.5%',
    invoiceNumberPrefix: 'INV-',
    billingContactEmail: 'billing@midcoast.example',
  },
  paymentSettings: {
    remitChecksTo: 'Midcoast Concrete Pumping LLC, PO Box 412, Warren, ME 04864',
    acceptedPaymentMethods: 'ACH Direct Deposit, Check, Wire Transfer',
  },
  services: [
    {
      id: 'srv-1',
      name: '28m boom pump',
      rate: 225,
      rateUnit: '/ hour',
      minimum: '4 hours',
      status: 'Active',
    },
    {
      id: 'srv-2',
      name: '34m boom pump',
      rate: 250,
      rateUnit: '/ hour',
      minimum: '4 hours',
      status: 'Active',
    },
    {
      id: 'srv-3',
      name: 'Line pump',
      rate: 200,
      rateUnit: '/ hour',
      minimum: '3 hours',
      status: 'Active',
    },
    {
      id: 'srv-4',
      name: '47m boom pump',
      rate: 310,
      rateUnit: '/ hour',
      minimum: '4 hours',
      status: 'Active',
    },
  ],
  charges: [
    {
      id: 'chg-1',
      name: 'Travel',
      rate: 150,
      unit: 'Per hour',
      status: 'Active',
    },
    {
      id: 'chg-2',
      name: 'Off-site washout',
      rate: 100,
      unit: 'Per job',
      status: 'Active',
    },
    {
      id: 'chg-3',
      name: 'Extra hose',
      rate: 2,
      unit: 'Per foot',
      status: 'Active',
    },
    {
      id: 'chg-4',
      name: 'Fuel surcharge',
      rate: 45,
      unit: 'Per job',
      status: 'Active',
    },
  ],
  officeAlerts: [
    {
      id: 'off-1',
      alert: 'Operator running late',
      info: "Alerts you when ETA exceeds the job's arrive-by time by your chosen threshold.",
      when: 'ETA 10+ min late',
      notify: 'Dispatcher',
      channel: 'In-app + text',
      enabled: true,
    },
    {
      id: 'off-2',
      alert: 'Assignment not acknowledged',
      info: 'Triggered if the assigned driver has not acknowledged within departure window.',
      when: '30 min before departure',
      notify: 'Dispatcher',
      channel: 'In-app',
      enabled: true,
    },
    {
      id: 'off-3',
      alert: 'Job missing pump or operator',
      info: 'Safety alert for unassigned or unconfirmed pours.',
      when: '60 min before arrival',
      notify: 'Dispatcher',
      channel: 'In-app',
      enabled: true,
    },
    {
      id: 'off-4',
      alert: 'Customer change or cancellation',
      info: 'Notifies dispatch instantly when a customer modifies job time or cancels.',
      when: 'Immediately',
      notify: 'Dispatcher',
      channel: 'In-app + text',
      enabled: true,
    },
    {
      id: 'off-5',
      alert: 'Breakdown or job issue',
      info: 'Urgent notification if an operator logs mechanical trouble or hose plug.',
      when: 'When operator reports',
      notify: 'Dispatcher + owner',
      channel: 'In-app + text',
      enabled: true,
    },
    {
      id: 'off-6',
      alert: 'Work ticket missing',
      info: 'Alerts accounting if hours and volume were not submitted on time.',
      when: '2 hours after job ends',
      notify: 'Billing',
      channel: 'In-app',
      enabled: true,
    },
  ],
};

const STORAGE_KEY = 'pumpdesk_settings_state_v1';

let currentSettings: SettingsState = INITIAL_SETTINGS;

function loadInitialSettings(): SettingsState {
  if (typeof window === 'undefined') return INITIAL_SETTINGS;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        ...INITIAL_SETTINGS,
        ...parsed,
        company: { ...INITIAL_SETTINGS.company, ...parsed.company },
        invoiceSettings: {
          ...INITIAL_SETTINGS.invoiceSettings,
          ...parsed.invoiceSettings,
        },
        paymentSettings: {
          ...INITIAL_SETTINGS.paymentSettings,
          ...parsed.paymentSettings,
        },
      };
    }
  } catch {
    // fallback
  }
  return INITIAL_SETTINGS;
}

if (typeof window !== 'undefined') {
  currentSettings = loadInitialSettings();
}

const listeners = new Set<() => void>();

function notify() {
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(currentSettings));
    } catch {
      // ignore
    }
  }
  listeners.forEach((listener) => listener());
}

export function updateCompanyDetails(updates: Partial<CompanyDetails>) {
  currentSettings = {
    ...currentSettings,
    company: {
      ...currentSettings.company,
      ...updates,
    },
  };
  notify();
}

export function updateInvoiceSettings(updates: Partial<InvoiceSettings>) {
  currentSettings = {
    ...currentSettings,
    invoiceSettings: {
      ...(currentSettings.invoiceSettings || INITIAL_SETTINGS.invoiceSettings),
      ...updates,
    },
  };
  notify();
}

export function updatePaymentSettings(updates: Partial<PaymentSettings>) {
  currentSettings = {
    ...currentSettings,
    paymentSettings: {
      ...(currentSettings.paymentSettings || INITIAL_SETTINGS.paymentSettings),
      ...updates,
    },
  };
  notify();
}

export function updateOfficeAlert(
  id: string,
  updates: Partial<OfficeAlertRule>
) {
  currentSettings = {
    ...currentSettings,
    officeAlerts: currentSettings.officeAlerts.map((rule) =>
      rule.id === id ? { ...rule, ...updates } : rule
    ),
  };
  notify();
}

export function addPricingService(service: Omit<PricingService, 'id'>) {
  const newService: PricingService = {
    ...service,
    id: `srv-${Date.now()}`,
  };
  currentSettings = {
    ...currentSettings,
    services: [...currentSettings.services, newService],
  };
  notify();
}

export function updatePricingService(id: string, updates: Partial<PricingService>) {
  currentSettings = {
    ...currentSettings,
    services: currentSettings.services.map((s) =>
      s.id === id ? { ...s, ...updates } : s
    ),
  };
  notify();
}

export function addAdditionalCharge(charge: Omit<AdditionalCharge, 'id'>) {
  const newCharge: AdditionalCharge = {
    ...charge,
    id: `chg-${Date.now()}`,
  };
  currentSettings = {
    ...currentSettings,
    charges: [...currentSettings.charges, newCharge],
  };
  notify();
}

export function updateAdditionalCharge(id: string, updates: Partial<AdditionalCharge>) {
  currentSettings = {
    ...currentSettings,
    charges: currentSettings.charges.map((c) =>
      c.id === id ? { ...c, ...updates } : c
    ),
  };
  notify();
}

export function resetSettingsToDefaults() {
  currentSettings = INITIAL_SETTINGS;
  notify();
}

function subscribe(callback: () => void) {
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}

function getSnapshot(): SettingsState {
  return currentSettings;
}

function getServerSnapshot(): SettingsState {
  return INITIAL_SETTINGS;
}

export function useSettingsStore() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
