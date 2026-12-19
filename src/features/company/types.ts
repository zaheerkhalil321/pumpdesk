/** The company profile as the Settings form shows it. */
export interface CompanyProfile {
  companyName: string;
  legalBusinessName: string;
  /** Shown as (207) 555-0100. */
  phone: string;
  email: string;
  website: string;
  logoText: string;
  streetAddress: string;
  suiteUnit: string;
  city: string;
  /** Two-letter code, e.g. "ME". */
  state: string;
  zipCode: string;
  /** The street's map point from Google, or null. */
  latitude: number | null;
  longitude: number | null;
  useAddressOnInvoices: boolean;
  /** The customer agrees to these on the pour confirmation page. Empty when not set. */
  termsUrl: string;
}
