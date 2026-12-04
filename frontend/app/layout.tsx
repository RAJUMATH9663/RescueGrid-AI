import type { Metadata } from 'next';
import 'leaflet/dist/leaflet.css';
import './style.css';

export const metadata: Metadata = {
  title: 'RescueGrid AI | Simulation desk',
  description: 'A tabletop emergency coordination dashboard for simulated reports and review.',
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}

