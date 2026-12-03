import { MessageSquare, Phone } from 'lucide-react';

/** "Call us" and "Text us": the way to ask for a change until that comes in a later version. */
export function ContactButtons({ phone }: { phone: string | null }) {
  if (!phone) return null;
  const digits = phone.replace(/[^\d+]/g, '');
  const tel = digits.startsWith('+') ? digits : `+1${digits}`;
  return (
    <div className="grid grid-cols-2 gap-2.5">
      <a
        href={`tel:${tel}`}
        className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-800 hover:bg-slate-50"
      >
        <Phone className="h-4 w-4" />
        Call us
      </a>
      <a
        href={`sms:${tel}`}
        className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-800 hover:bg-slate-50"
      >
        <MessageSquare className="h-4 w-4" />
        Text us
      </a>
    </div>
  );
}
