'use client';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Activity, ArrowUpRight, ClipboardList, MapPin, Plus, Radio, ShieldCheck } from 'lucide-react';
import { center, type Incident, type Location, type Resource } from '../../shared/model';

const Map = dynamic(() => import('./map'), { ssr: false, loading: () => <div className="map loading">Loading map…</div> });
const empty = { title: '', description: '', lat: String(center.lat), lng: String(center.lng) };
const stamp = (value: string) => new Date(value).toLocaleString('en-IN', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata',
});

async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch('/api/' + path, {
    method, cache: 'no-store',
    ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    const message = data?.message;
    throw new Error(Array.isArray(message) ? message.join(' · ') : message || 'Could not reach the API. Check the startup terminal.');
  }
  return data;
}

function readImage(file: File) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) {
    return Promise.reject(new Error('Choose a PNG, JPEG or WebP sample image up to 2 MB.'));
  }
  return new Promise<{ mimeType: string; data: string }>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ mimeType: file.type, data: String(reader.result).split(',')[1] });
    reader.onerror = () => reject(new Error('The sample image could not be read.'));
    reader.readAsDataURL(file);
  });
}

export default function Dashboard() {
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [resources, setResources] = useState<Resource[]>([]);
  const [selectedId, select] = useState<string>();
  const [health, setHealth] = useState<{ geminiConfigured: boolean }>();
  const [form, setForm] = useState(empty);
  const [file, setFile] = useState<File>();
  const [consent, setConsent] = useState(false);
  const [pin, setPin] = useState<Location>();
  const [reviewer, setReviewer] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [filter, setFilter] = useState('All');
  const incident = incidents.find(item => item.id === selectedId);

  const load = useCallback(async () => {
    setError('');
    try {
      const [orders, units, state] = await Promise.all([
        api<Incident[]>('incidents'), api<Resource[]>('resources'),
        api<{ geminiConfigured: boolean }>('health'),
      ]);
      setIncidents(orders); setResources(units); setHealth(state);
      select(current => orders.some(item => item.id === current) ? current : orders[0]?.id);
    } catch (cause) { setError((cause as Error).message); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const pick = useCallback((point: Location) => {
    setForm(current => ({ ...current, lat: String(point.lat), lng: String(point.lng) }));
    setPin(point);
    setStatus('Map location copied to the new report.');
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    setBusy('report'); setError(''); setStatus('');
    try {
      const image = file && await readImage(file);
      const created = await api<Incident>('incidents', 'POST', {
        ...form, lat: Number(form.lat), lng: Number(form.lng), image, consentToSendImage: consent,
      });
      setIncidents(current => [created, ...current].slice(0, 100));
      openIncident(created.id);
      setFilter('All'); setForm(empty); setPin(undefined); setFile(undefined); setConsent(false);
      element.reset();
      setStatus('Report saved and ready for review.');
    } catch (cause) { setError((cause as Error).message); }
    finally { setBusy(''); }
  }

  function openIncident(id: string) {
    select(id); setReviewer(''); setNote('');
  }

  async function decide(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!incident) return;
    const button = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const decision = button?.value;
    if (!decision) return;
    setBusy('decision'); setError(''); setStatus('');
    try {
      const revised = await api<Incident>('incidents/' + encodeURIComponent(incident.id) + '/decision', 'PATCH',
        { status: decision, reviewer, note });
      setIncidents(current => current.map(item => item.id === revised.id ? revised : item));
      setStatus('Review decision recorded.');
    } catch (cause) { await load(); setError((cause as Error).message); }
    finally { setBusy(''); }
  }

  return <>
    <header><div className="top">
      <a className="brand" href="#"><span className="brand-icon"><Activity size={22}/></span>RescueGrid <small>AI</small></a>
      <nav aria-label="Dashboard sections"><a href="#overview">Overview</a><a href="#history">Incident history</a><a href="#resources">Resources</a></nav>
      <span className="mode"><Radio size={15}/> Simulation mode</span>
    </div></header>
    <main id="overview">
      <div className="intro"><div><h1>Operations overview</h1>
        <p>Review exercise reports and coordinate simulated resources.</p></div>
        <a className="button primary" href="#report"><Plus size={17}/> New report</a></div>
      <div className="banner"><ShieldCheck size={19}/><div><strong>Tabletop exercise only</strong>
        <span> All incidents and resources are simulated. Approval only records a decision.</span></div>
        <span className="model">{health ? health.geminiConfigured ? 'Gemini configured' : 'Demo rules mode' : 'API status unknown'}</span></div>
      {error && <div className="error" role="alert">{error} <button onClick={load} disabled={!!busy}>Refresh data</button></div>}
      <div className="notice" role="status">{status}</div>
      <section className="stats" aria-label="Dashboard totals">
        <div><ClipboardList/><span>Recent reports<strong>{incidents.length}</strong></span></div>
        <div><ShieldCheck/><span>Awaiting review<strong>{incidents.filter(item => item.status === 'Pending').length}</strong></span></div>
        <div><Radio/><span>Available simulated resources<strong>{resources.filter(item => item.available).length}</strong></span></div>
      </section>
      <div className="grid">
        <section className="card" id="resources">
          <div className="cardhead"><div><h2>Resource map</h2><p>Select the map to set a new report location.</p></div><MapPin size={21}/></div>
          <Map resources={resources} incident={incident} pin={pin} onPick={pick}/>
          <div className="legend"><span><i className="teal"/> Available</span><span><i className="gray"/> Unavailable</span><span><i className="red"/> Selected incident</span><span><i className="purple"/> New report</span></div>
          <details className="inventory"><summary>Simulated resource directory ({resources.length})</summary>
            <ul>{resources.map(resource => <li key={resource.id}><strong>{resource.name}</strong><span>{resource.type} · {resource.available ? 'Available' : 'Unavailable'}</span></li>)}</ul>
          </details>
        </section>
        <section className="card report" id="report">
          <div className="cardhead"><div><h2>New exercise report</h2><p>Use fictional details and sample images only.</p></div></div>
          <form onSubmit={submit}>
            <label>Incident title<input required minLength={3} maxLength={100} value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="e.g. Waterlogging near Kurla"/></label>
            <label>Situation description<textarea required minLength={10} maxLength={2000} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} placeholder="Describe what happened in the exercise…"/></label>
            <div className="coords">
              <label>Latitude<input required type="number" min={-90} max={90} step="any" value={form.lat} onChange={e => setForm({ ...form, lat: e.target.value })}/></label>
              <label>Longitude<input required type="number" min={-180} max={180} step="any" value={form.lng} onChange={e => setForm({ ...form, lng: e.target.value })}/></label>
            </div>
            {health?.geminiConfigured && <>
              <label>Sample image (optional, up to 2 MB)<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e => setFile(e.target.files?.[0])}/></label>
              {file && <label className="check"><input type="checkbox" required checked={consent} onChange={e => setConsent(e.target.checked)}/> Send this sample image to Gemini.</label>}
            </>}
            <button className="button primary wide" disabled={!!busy}>{busy === 'report' ? 'Preparing draft…' : 'Create report'}<ArrowUpRight size={17}/></button>
          </form>
        </section>
        <section className="card" id="history">
          <div className="cardhead"><div><h2>Incident history</h2><p>Up to 100 recent exercise reports · IST</p></div>
            <select aria-label="Filter incident history" value={filter} onChange={e => setFilter(e.target.value)}>
              {['All', 'Pending', 'Approved', 'Rejected'].map(value => <option key={value}>{value}</option>)}
            </select></div>
          <div className="queue">
            {!incidents.some(item => filter === 'All' || item.status === filter) && <p>No matching reports.</p>}
            {incidents.filter(item => filter === 'All' || item.status === filter).map(item =>
              <button key={item.id} className="entry" aria-pressed={item.id === incident?.id} onClick={() => openIncident(item.id)}>
                <span><strong>{item.title}</strong><small>{item.plan.kind} · {stamp(item.createdAt)}</small></span>
                <span className={'pill ' + item.status.toLowerCase()}>{item.status}</span>
              </button>)}
          </div>
        </section>
        <section className="card review" aria-label="Incident review">
          <div className="cardhead"><div><h2>Response review</h2><p>{incident ? incident.title : 'Select an incident from history.'}</p></div>
            {incident && <span className={'pill ' + incident.status.toLowerCase()}>{incident.status}</span>}</div>
          {incident && <div className="review-body" key={incident.id}>
            <div className="tags"><span>{incident.plan.kind}</span><span>{incident.plan.severity} severity estimate</span><span>{incident.source}</span></div>
            {incident.source === 'Demo fallback' && <p className="muted">Gemini did not return a usable plan. Demo rules generated this draft.</p>}
            <details><summary>Original report</summary><p>{incident.description}</p><small>{incident.lat}, {incident.lng}</small></details>
            <p>{incident.plan.summary}</p>
            <h3>Suggested review steps</h3><ol>{incident.plan.steps.map((step, index) => <li key={index}>{step}</li>)}</ol>
            <h3>Nearby simulated resources</h3>
            {incident.resources.length ? <ul className="matches">{incident.resources.map(resource => <li key={resource.id}><strong>{resource.name}</strong><span>{resource.type} · {resource.distance.toFixed(1)} km straight line</span></li>)}</ul>
              : <p className="muted">No matching simulated resources within 50 km.</p>}
            {incident.decision ? <div className="decision"><strong>{incident.status} by {incident.decision.reviewer}</strong><small>{stamp(incident.decision.at)} IST</small><p>{incident.decision.note}</p></div>
              : <form onSubmit={decide} className="decision">
                  <label>Reviewer name<input required minLength={2} maxLength={60} value={reviewer} onChange={e => setReviewer(e.target.value)}/></label>
                  <label>Decision note<textarea required minLength={2} maxLength={500} value={note} onChange={e => setNote(e.target.value)}/></label>
                  <div className="actions"><button type="submit" value="Approved" className="button primary" disabled={!!busy}>Approve plan</button>
                    <button type="submit" value="Rejected" className="button secondary" disabled={!!busy}>Reject plan</button></div>
                </form>}
          </div>}
        </section>
      </div>
      <footer>RescueGrid AI · Simulation desk</footer>
    </main>
  </>;
}

