import { useEffect, useRef, useState } from 'react';
import 'leaflet/dist/leaflet.css';
import pin from '../assets/icons/pin-22.svg';

const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const CREDIT = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors';

// The same navy circle and pin the design uses, as the map marker.
const MARKER = `<span class="flex size-11 items-center justify-center rounded-full bg-navy shadow-lg ring-2 ring-white"><img src="${pin}" alt="" /></span>`;

/**
 * An OpenStreetMap map centered on one place, with a pin on it.
 * Leaflet is loaded on demand so it stays out of the main bundle.
 * The page still scrolls over the map: zooming is by the +/- buttons, pinch or double-click.
 */
export default function LocationMap({ lat, lng, label }) {
  const container = useRef(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let map = null;
    let cancelled = false;
    import('leaflet')
      .then(({ default: L }) => {
        if (cancelled || !container.current) return;
        map = L.map(container.current, { center: [lat, lng], zoom: 16, scrollWheelZoom: false });
        map.attributionControl.setPrefix(false);
        L.tileLayer(TILES, { maxZoom: 19, attribution: CREDIT }).addTo(map);
        L.marker([lat, lng], {
          icon: L.divIcon({ className: '', html: MARKER, iconSize: [44, 44], iconAnchor: [22, 22] }),
          title: label,
          alt: label,
          keyboard: false,
        }).addTo(map);
      })
      .catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; if (map) map.remove(); };
  }, [lat, lng, label]);

  if (failed) return null;
  // `isolate` keeps Leaflet's high z-indexes from covering the app's top bar and bottom tabs.
  return <div ref={container} className="absolute inset-0 isolate z-0" aria-label={`Map showing ${label}`} />;
}
