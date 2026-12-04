import { formatInTimeZone } from 'date-fns-tz';

export interface InspectionAlertData {
  customerName: string;
  contactName: string | null;
  jobNumber: string;
  siteLabel: string;
  scheduledStart: string;
  timezone: string;
}

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

/** The text dispatch gets when a customer taps "Waiting on inspection". Short enough for two SMS parts. */
export function renderInspectionAlert(data: InspectionAlertData): string {
  const when = `${formatInTimeZone(data.scheduledStart, data.timezone, 'EEE MMM d')} at ${formatInTimeZone(data.scheduledStart, data.timezone, 'h:mm a')}`;
  const contact = data.contactName ? ` Contact: ${clip(data.contactName, 40)}.` : '';
  return (
    `PumpDesk: ${clip(data.customerName, 60)} is waiting on inspection for ${data.jobNumber} ` +
    `(${when}, ${clip(data.siteLabel, 80)}).${contact} The order is now Inspection Pending.`
  );
}
