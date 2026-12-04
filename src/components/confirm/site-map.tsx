import { Navigation } from 'lucide-react';

/** How far the map shows around the pin, in degrees (about a kilometre each way). */
const SPAN = 0.008;

/**
 * The site on a small map so the customer can check the pin is right, with Directions under it.
 * OpenStreetMap's embed (allowed by our security policy); no referrer is sent, so the secret link
 * never reaches the map service.
 */
export function SiteMap({ latitude, longitude, address }: { latitude: number; longitude: number; address: string }) {
  const bbox = [longitude - SPAN, latitude - SPAN / 1.6, longitude + SPAN, latitude + SPAN / 1.6]
    .map((n) => n.toFixed(5))
    .join(',');
  const src = `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(bbox)}&layer=mapnik&marker=${latitude},${longitude}`;
  const directions = `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}`;
  return (
    <figure className="space-y-2.5">
      <figcaption className="text-center text-xs font-semibold text-slate-600">
        Please check the pin is at your site
      </figcaption>
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-inner">
        <iframe
          title={`Map of ${address}`}
          src={src}
          loading="lazy"
          referrerPolicy="no-referrer"
          className="block h-48 w-full border-0"
        />
      </div>
      <a
        href={directions}
        target="_blank"
        rel="noreferrer noopener"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:underline"
      >
        <Navigation className="h-4 w-4" />
        Get directions
      </a>
    </figure>
  );
}
