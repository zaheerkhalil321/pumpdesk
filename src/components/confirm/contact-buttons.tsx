import { MessageSquare, Phone } from 'lucide-react';

/** "Call us" and "Text us": the way to ask for a change until that comes in a later version. */
export function ContactButtons({ phone }: { phone: string | null }) {
  if (!phone) return null;
  const digits = phone.replace(/[^\d+]/g, '');
  const tel = digits.startsWith('+') ? digits : `+1${digits}`;
  const linkClass =
    'inline-flex h-12 items-center justify-center gap-2 rounded-2xl text-sm font-semibold text-slate-700 ring-1 ring-inset ring-slate-200 bg-white transition-colors hover:bg-slate-50 active:bg-slate-100';
  return (
    <div className="grid grid-cols-2 gap-3">
      <a href={`tel:${tel}`} className={linkClass}>
        <Phone className="h-4 w-4 text-brand" />
        Call us
      </a>
      <a href={`sms:${tel}`} className={linkClass}>
        <MessageSquare className="h-4 w-4 text-brand" />
        Text us
      </a>
    </div>
  );
}
