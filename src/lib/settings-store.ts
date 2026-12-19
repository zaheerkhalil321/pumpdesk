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
  /** The street's map point from a Google pick; null when typed by hand. */
  latitude?: number | null;
  longitude?: number | null;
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

/** An extra charge and its rate. No unit: Jessie wants a quantity instead, once charges can go on a job. */
export interface AdditionalCharge {
  id: string;
  name: string;
  rate: number;
  status: 'Active' | 'Inactive';
}

export const DEFAULT_PAYMENT_TERMS = 'Net 30';

/** The payment terms an admin can choose from. Jessie asked for no "Custom". */
export const PAYMENT_TERMS = ['Due on receipt', 'Net 7', 'Net 15', DEFAULT_PAYMENT_TERMS, 'Net 45', 'Net 60', 'Net 90'] as const;

export interface InvoiceSettings {
  paymentTerms: string;
  invoiceNumberPrefix: string;
  billingContactEmail: string;
}

export interface PaymentSettings {
  remitChecksTo: string;
}

export interface SettingsState {
  company: CompanyDetails;
  services: PricingService[];
  charges: AdditionalCharge[];
  invoiceSettings: InvoiceSettings;
  paymentSettings: PaymentSettings;
}

export const INITIAL_SETTINGS: SettingsState = {
  company: {
    companyName: 'Midcoast Concrete Pumping',
    legalBusinessName: 'Midcoast Concrete Pumping LLC',
    phone: '(207) 555-0100',
    email: '',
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
    paymentTerms: DEFAULT_PAYMENT_TERMS,
    invoiceNumberPrefix: 'INV-',
    billingContactEmail: '',
  },
  paymentSettings: {
    remitChecksTo: '',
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
      status: 'Active',
    },
    {
      id: 'chg-2',
      name: 'Off-site washout',
      rate: 100,
      status: 'Active',
    },
    {
      id: 'chg-3',
      name: 'Extra hose',
      rate: 2,
      status: 'Active',
    },
    {
      id: 'chg-4',
      name: 'Fuel surcharge',
      rate: 45,
      status: 'Active',
    },
  ],
};

const STORAGE_KEY = 'pumpdesk_settings_state_v1';

/** Sample values earlier versions filled in. A browser that kept them shows the empty box instead. */
const OLD_SAMPLE_VALUES = new Set([
  'billing@midcoast.example',
  'Midcoast Concrete Pumping LLC, PO Box 412, Warren, ME 04864',
]);
const unlessSample = (value: unknown): string =>
  typeof value === 'string' && !OLD_SAMPLE_VALUES.has(value) ? value : '';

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
          billingContactEmail: unlessSample(parsed.invoiceSettings?.billingContactEmail),
        },
        paymentSettings: {
          ...INITIAL_SETTINGS.paymentSettings,
          ...parsed.paymentSettings,
          remitChecksTo: unlessSample(parsed.paymentSettings?.remitChecksTo),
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

/** Removes a pump service for good. Services live in this browser only, so nothing else refers to them. */
export function removePricingService(id: string) {
  currentSettings = {
    ...currentSettings,
    services: currentSettings.services.filter((s) => s.id !== id),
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

/** Removes a charge for good. Charges live in this browser only, so nothing else refers to them. */
export function removeAdditionalCharge(id: string) {
  currentSettings = {
    ...currentSettings,
    charges: currentSettings.charges.filter((c) => c.id !== id),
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
