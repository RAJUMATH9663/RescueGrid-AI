'use client';
import { useEffect, useRef } from 'react';
import L from 'leaflet';
import { center, type Incident, type Location, type Resource } from '../../shared/model';

type Props = { resources: Resource[]; incident?: Incident; pin?: Location; onPick: (point: Location) => void };

export default function ResourceMap({ resources, incident, pin, onPick }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const markers = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    const instance = L.map(container.current!, { scrollWheelZoom: false }).setView([center.lat, center.lng], 12);
    map.current = instance;
    L.tileLayer(process.env.NEXT_PUBLIC_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(instance);
    markers.current = L.layerGroup().addTo(instance);
    const resize = new ResizeObserver(() => instance.invalidateSize());
    resize.observe(container.current!);
    return () => { resize.disconnect(); instance.remove(); map.current = null; markers.current = null; };
  }, []);

  useEffect(() => {
    const instance = map.current!;
    const click = (event: L.LeafletMouseEvent) => onPick({
      lat: Number(event.latlng.lat.toFixed(5)), lng: Number(event.latlng.wrap().lng.toFixed(5)),
    });
    instance.on('click', click);
    return () => { instance.off('click', click); };
  }, [onPick]);

  useEffect(() => {
    const layer = markers.current!;
    layer.clearLayers();
    function marker(point: Location, label: string, color: string, radius = 8) {
      const popup = document.createElement('span');
      popup.textContent = label;
      L.circleMarker([point.lat, point.lng], {
        radius, color: 'white', weight: 2, fillColor: color, fillOpacity: 1, bubblingMouseEvents: false,
      }).bindPopup(popup).addTo(layer);
    }
    resources.forEach(resource => marker(resource,
      resource.name + ' · Simulated ' + resource.type.toLowerCase() + (resource.available ? '' : ' · Unavailable'),
      resource.available ? '#087e82' : '#64748b'));
    if (incident) marker(incident, incident.title + ' · Simulation', '#bc442f', 10);
    if (pin) marker(pin, 'New report location', '#603bb6', 9);
  }, [resources, incident, pin]);

  useEffect(() => {
    if (incident) map.current?.setView([incident.lat, incident.lng], 12);
  }, [incident?.id, incident?.lat, incident?.lng]);

  return <div className="map" ref={container} aria-label="Interactive map of simulated resources" />;
}

