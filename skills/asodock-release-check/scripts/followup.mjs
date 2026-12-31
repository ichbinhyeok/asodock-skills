#!/usr/bin/env node
import { writeFile } from 'node:fs/promises';
import { existsSync, realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { checkResponse, saved, compare, run } from './rank.mjs';

const help = 'node scripts/followup.mjs RELEASE_UTC before.json [later.json ...] [--check NEW.json --allow-public]';
const ensure = (ok, message) => { if (!ok) throw Error(message); };
const hour = 3600000;
const iso = ms => new Date(ms).toISOString();
function time(value) {
  const stamp = Date.parse(value);
  ensure(typeof value === 'string' && Number.isFinite(stamp) &&
    /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value) &&
    (value === iso(stamp) || value === iso(stamp).replace('.000Z','Z')),
    'Use a valid UTC time, such as 2026-12-30T09:00:00Z.');
  return stamp;
}

// Each reading occupies only its own window. Never backfill missed windows.
export function timeline(release, snapshots, now = Date.now()) {
  const start = time(release);
  const views = snapshots.map(data => checkResponse(data));
  const base = views[0];
  ensure(base?.app && time(base.r.checkedAt) < start, 'Use one app observation from before the release.');
  const windows = [24,72,168].map(hours => ({hours,opensAt:iso(start+hours*hour), readings:[]}));
  const early = [];
  const reading = ({r, outside}) => ({
    checkedAt:r.checkedAt, depth:r.observedDepth, status:r.dataStatus,
    rank: outside ? null : r.rank,
    changeFromBaseline: outside || base.outside ? null : base.r.rank - r.rank
  });
  for (const [i,view] of views.entries()) {
    const at = time(view.r.checkedAt);
    ensure(at <= now, 'An observation is in the future.');
    if (!i) continue;
    compare(views[i-1], view);
    ensure(at >= start, 'Later observations must be from the release or later.');
    const window = windows.findLast(w => at >= Date.parse(w.opensAt));
    (window?.readings ?? early).push(reading(view));
  }
  for (const [i,window] of windows.entries()) {
    window.state = window.readings.length ? 'observed' : now < Date.parse(window.opensAt) ? 'upcoming'
      : windows[i+1] && now >= Date.parse(windows[i+1].opensAt) ? 'missed' : 'due';
  }
  const next = windows.find(w => ['due','upcoming'].includes(w.state));
  const {r} = base;
  return {
    appUrl:base.app.appUrl, store:base.store, country:base.country, keyword:r.keyword,
    source:r.source, locale:r.locale ?? null, requestedLanguage:r.pageLanguage?.requested ?? null,
    reportedLanguage:r.pageLanguage?.reported ?? null, release:iso(start), baseline:reading(base),
    early, windows, next:next ? {state:next.state, opensAt:next.opensAt} : null,
    interpretation:'Positive change means a better observed position. Null means no numeric comparison. Check depth and actual timestamps. No attribution to the release.',
    scheduling:'Local review only. No background job or account change.'
  };
}

export async function followup(args, request = fetch, clock = Date.now) {
  const [release,...files] = args;
  const index = files.findIndex(x=>x.startsWith('--'));
  const flags = index < 0 ? [] : files.splice(index);
  ensure(files.length && (!flags.length || (flags.length===3 && flags[0]==='--check' &&
    flags[1].endsWith('.json') && !flags[1].startsWith('-') && flags[2]==='--allow-public')),help);
  const snapshots = await Promise.all(files.map(saved));
  const before = timeline(release,snapshots,clock());
  if (!flags.length) return before;
  ensure(before.next?.state==='due','No check due. No request sent.');
  ensure(!existsSync(flags[1]),'EEXIST: choose a new output file. No request sent.');
  const data = JSON.parse(await run(['compare',before.appUrl,before.country,before.keyword,'--allow-public','--snapshot'],request));
  const result = timeline(release,[...snapshots,data],clock());
  ensure(time(data.observations[0].checkedAt) >= time(before.next.opensAt),
    'Observation predates the due window. No result saved. Try later.');
  await writeFile(flags[1],JSON.stringify(data,null,2)+'\n',{flag:'wx',mode:0o600});
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  try { console.log(JSON.stringify(await followup(process.argv.slice(2)),null,2)); }
  catch (e) { console.error('ASODock · '+e.message); process.exitCode=2; }
}
