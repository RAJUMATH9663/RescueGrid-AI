export type Kind = 'Medical' | 'Flood' | 'Fire' | 'Other';
export type Severity = 'Low' | 'Moderate' | 'High';
export type Location = { lat: number; lng: number };
export type Resource = Location & {
  id: string; name: string; type: 'Hospital' | 'Ambulance' | 'Shelter' | 'Rescue team';
  available: boolean;
};
export type Report = Location & { title: string; description: string };
export type Plan = { kind: Kind; severity: Severity; summary: string; steps: string[] };
export type Incident = Report & {
  id: string; createdAt: string; status: 'Pending' | 'Approved' | 'Rejected';
  plan: Plan; source: 'Gemini' | 'Demo rules' | 'Demo fallback';
  resources: (Resource & { distance: number })[];
  decision?: { reviewer: string; note: string; at: string };
};
export const center: Location = { lat: 19.076, lng: 72.8777 };

