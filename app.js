/* ===================== AKX FITNESS — APP LOGIC =====================
   Vanilla JS SPA. State persists in localStorage so it survives
   app restarts. No backend needed — works fully offline.
====================================================================*/

const RECOVERY_HOURS = 48;
const STORAGE_KEY = 'akx_fitness_state_v1';

const EXERCISES = [
  { id: 'bench_press', name: 'Bench Press', muscle: 'Chest' },
  { id: 'incline_db_press', name: 'Incline DB Press', muscle: 'Chest' },
  { id: 'push_up', name: 'Push Up', muscle: 'Chest' },
  { id: 'shoulder_press', name: 'Shoulder Press', muscle: 'Shoulders' },
  { id: 'lateral_raise', name: 'Lateral Raise', muscle: 'Shoulders' },
  { id: 'lat_pulldown', name: 'Lat Pulldown', muscle: 'Back' },
  { id: 'barbell_row', name: 'Barbell Row', muscle: 'Back' },
  { id: 'deadlift', name: 'Deadlift', muscle: 'Back' },
  { id: 'back_squat', name: 'Back Squat', muscle: 'Legs' },
  { id: 'leg_press', name: 'Leg Press', muscle: 'Legs' },
  { id: 'lunges', name: 'Lunges', muscle: 'Legs' },
  { id: 'plank', name: 'Plank', muscle: 'Core' },
  { id: 'crunches', name: 'Crunches', muscle: 'Core' },
  { id: 'bicep_curl', name: 'Bicep Curl', muscle: 'Arms' },
  { id: 'tricep_pushdown', name: 'Tricep Pushdown', muscle: 'Arms' },
];

const TEMPLATES = [
  { id: 'push_day', name: 'Push Day', desc: 'Chest, Shoulders, Triceps', exerciseIds: ['bench_press', 'incline_db_press', 'shoulder_press', 'tricep_pushdown'] },
  { id: 'pull_day', name: 'Pull Day', desc: 'Back & Biceps', exerciseIds: ['lat_pulldown', 'barbell_row', 'deadlift', 'bicep_curl'] },
  { id: 'leg_day', name: 'Leg Day', desc: 'Quads, Glutes, Hamstrings', exerciseIds: ['back_squat', 'leg_press', 'lunges'] },
  { id: 'core_day', name: 'Core & Abs', desc: 'Core stability', exerciseIds: ['plank', 'crunches'] },
  { id: 'full_body', name: 'Full Body', desc: 'One of each', exerciseIds: ['back_squat', 'bench_press', 'barbell_row', 'shoulder_press'] },
];

const MUSCLE_GROUPS = [...new Set(EXERCISES.map(e => e.muscle))];

function defaultState() {
  return {
    history: [],
    lastTrained: {},
    bodyWeight: [],
    session: null,
  };
}

let state = loadState();

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw);
    return { ...defaultState(), ...parsed };
  } catch (e) {
    return defaultState();
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

/* ---------- helpers ---------- */
function fmtHrs(h) {
  if (h < 1) return `${Math.round(h * 60)}m rem`;
  return `${Math.floor(h)}h rem`;
}

function muscleStatus(muscle) {
  const last = state.lastTrained[muscle];
  if (!last) return { status: 'READY', detail: 'Fully recovered', pct: 1 };
  const hoursSince = (Date.now() - new Date(last).getTime()) / 3600000;
  if (hoursSince >= RECOVERY_HOURS) return { status: 'READY', detail: 'Fully recovered', pct: 1 };
  const remaining = RECOVERY_HOURS - hoursSince;
  return { status: 'RECOVERING', detail: fmtHrs(remaining), pct: hoursSince / RECOVERY_HOURS };
}

function currentStreak() {
  if (!state.history.length) return 0;
  const days = [...new Set(state.history.map(w => w.date.slice(0, 10)))].sort().reverse();
  let streak = 0;
  let cursor = new Date();
  cursor.setHours(0, 0, 0, 0);
  for (const d of days) {
    const day = new Date(d);
    day.setHours(0, 0, 0, 0);
    const diffDays = Math.round((cursor - day) / 86400000);
    if (diffDays === 0 || diffDays === 1) {
      streak++;
      cursor = day;
    } else break;
  }
  return streak;
}

function totalVolumeAllTime() {
  return state.history.reduce((sum, w) => sum + w.totalVolume, 0);
}

function last7DaysVolumes() {
  const buckets = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    const vol = state.history.filter(w => w.date.slice(0, 10) === key).reduce((s, w) => s + w.totalVolume, 0);
    buckets.push(vol);
  }
  return buckets;
}

function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('show'), 1800);
}

/* ---------- navigation ---------- */
function showPage(name) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.getElementById('page-' + name).classList.add('active');
  document.querySelectorAll('.nav-item').forEach(n => n.classList.toggle('active', n.dataset.page === name));
  window.scrollTo(0, 0);
  render();
  if (name !== 'workout') location.hash = name;
}

/* ---------- workout session ---------- */
function startWorkout(templateId) {
  if (state.session) {
    if (!confirm('You already have a workout in progress. Discard it and start a new one?')) return;
  }
  const tpl = TEMPLATES.find(t => t.id === templateId);
  const exercises = (tpl ? tpl.exerciseIds : []).map(id => {
    const ex = EXERCISES.find(e => e.id === id);
    return { exerciseId: ex.id, name: ex.name, muscle: ex.muscle, sets: [{ kg: 20, reps: 10, done: false }, { kg: 20, reps: 10, done: false }] };
  });
  state.session = { startedAt: new Date().toISOString(), name: tpl ? tpl.name : 'Custom Workout', exercises };
  saveState();
  showPage('workout');
}

function addExerciseToSession(exerciseId) {
  if (!state.session) state.session = { startedAt: new Date().toISOString(), name: 'Custom Workout', exercises: [] };
  const ex = EXERCISES.find(e => e.id === exerciseId);
  state.session.exercises.push({ exerciseId: ex.id, name: ex.name, muscle: ex.muscle, sets: [{ kg: 20, reps: 10, done: false }] });
  saveState();
  render();
}

function addSet(exIdx) {
  const sets = state.session.exercises[exIdx].sets;
  const last = sets[sets.length - 1];
  sets.push({ kg: last ? last.kg : 20, reps: last ? last.reps : 10, done: false });
  saveState();
  render();
}

function updateSet(exIdx, setIdx, field, value) {
  state.session.exercises[exIdx].sets[setIdx][field] = Number(value) || 0;
  saveState();
}

function toggleSetDone(exIdx, setIdx) {
  const s = state.session.exercises[exIdx].sets[setIdx];
  s.done = !s.done;
  saveState();
  render();
}

function removeExerciseFromSession(exIdx) {
  state.session.exercises.splice(exIdx, 1);
  saveState();
  render();
}

function discardWorkout() {
  if (!confirm('Discard this workout? This cannot be undone.')) return;
  state.session = null;
  saveState();
  showPage('home');
}

function finishWorkout() {
  const session = state.session;
  if (!session || session.exercises.length === 0) {
    toast('Add at least one exercise first');
    return;
  }
  let totalVolume = 0;
  const muscles = new Set();
  session.exercises.forEach(ex => {
    muscles.add(ex.muscle);
    ex.sets.forEach(s => { if (s.done) totalVolume += s.kg * s.reps; });
  });
  const durationSec = Math.round((Date.now() - new Date(session.startedAt).getTime()) / 1000);
  const record = {
    id: 'w_' + Date.now(),
    date: new Date().toISOString(),
    name: session.name,
    exercises: session.exercises,
    totalVolume,
    durationSec,
  };
  state.history.unshift(record);
  const now = new Date().toISOString();
  muscles.forEach(m => { state.lastTrained[m] = now; });
  state.session = null;
  saveState();
  toast('Workout saved 💪');
  showPage('home');
}

function logBodyWeight(kg) {
  if (!kg || kg <= 0) return;
  state.bodyWeight.unshift({ date: new Date().toISOString(), kg: Number(kg) });
  saveState();
  toast('Body weight logged');
  render();
}

/* ---------- rendering ---------- */
function render() {
  renderHome();
  renderWorkoutPage();
  renderTemplates();
  renderProgress();
  renderBody();
}

function renderHome() {
  const el = document.getElementById('page-home');
  const ready = MUSCLE_GROUPS.filter(m => muscleStatus(m).status === 'READY');
  const recovering = MUSCLE_GROUPS.filter(m => muscleStatus(m).status === 'RECOVERING');
  const streak = currentStreak();
  const vol = totalVolumeAllTime();
  const overallPct = Math.round((ready.length / MUSCLE_GROUPS.length) * 100);

  el.innerHTML = `
  <section class="card" style="display:flex;align-items:center;gap:20px;margin-bottom:20px;position:relative;overflow:hidden;">
    <div style="position:relative;width:140px;height:140px;flex-shrink:0;">
      <svg width="140" height="140" viewBox="0 0 100 100" style="transform:rotate(-90deg)">
        <circle cx="50" cy="50" r="40" fill="none" stroke="rgba(255,255,255,0.06)" stroke-width="10"/>
        <circle cx="50" cy="50" r="40" fill="none" stroke="url(#g1)" stroke-width="10" stroke-linecap="round"
          stroke-dasharray="251.2" stroke-dashoffset="${251.2 - (251.2 * overallPct / 100)}"/>
        <defs><linearGradient id="g1" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#b6c4ff"/><stop offset="100%" stop-color="#542ab0"/>
        </linearGradient></defs>
      </svg>
      <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;">
        <span style="font-size:28px;font-weight:800;color:var(--primary)">${overallPct}%</span>
        <span style="font-size:10px;font-weight:700;letter-spacing:.05em;color:var(--on-surface-variant)">READY</span>
      </div>
    </div>
    <div style="flex:1;">
      <h2 style="margin:0 0 6px;font-size:18px;font-weight:700;">Body Readiness</h2>
      <p style="margin:0 0 12px;font-size:13px;color:var(--on-surface-variant);">${recovering.length ? recovering.join(', ') + ' still recovering.' : 'Everything is ready to train!'}</p>
      <div style="display:flex;gap:10px;">
        <div style="flex:1;background:var(--surface-container-high);border-radius:16px;padding:8px;text-align:center;">
          <div style="font-weight:700;color:var(--primary);">${ready.length}</div>
          <div style="font-size:10px;color:var(--on-surface-variant);font-weight:700;">READY</div>
        </div>
        <div style="flex:1;background:var(--surface-container-high);border-radius:16px;padding:8px;text-align:center;">
          <div style="font-weight:700;color:var(--error);">${recovering.length}</div>
          <div style="font-size:10px;color:var(--on-surface-variant);font-weight:700;">RECOVERING</div>
        </div>
      </div>
    </div>
  </section>

  <h3 style="font-size:12px;font-weight:700;letter-spacing:.05em;color:var(--on-surface-variant);margin:0 0 12px;">MUSCLE GROUPS</h3>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:20px;">
    ${MUSCLE_GROUPS.map(m => {
      const s = muscleStatus(m);
      const readyState = s.status === 'READY';
      return `<div class="card" style="height:100px;display:flex;flex-direction:column;justify-content:space-between;${readyState ? '' : 'opacity:0.85;'}">
        <div style="display:flex;justify-content:space-between;align-items:start;">
          <span style="font-weight:600;font-size:15px;">${m}</span>
          <div style="width:8px;height:8px;border-radius:50%;background:${readyState ? 'var(--primary)' : 'var(--error)'};"></div>
        </div>
        <div>
          <span style="font-size:11px;font-weight:700;letter-spacing:.05em;color:${readyState ? 'var(--primary)' : 'var(--error)'};display:block;">${s.status}</span>
          ${readyState ? '' : `<span style="font-size:10px;color:var(--on-surface-variant);">${s.detail}</span>`}
        </div>
      </div>`;
    }).join('')}
  </div>

  <button class="btn-primary" onclick="startWorkout(null)" style="margin-bottom:8px;">
    <span class="material-symbols-outlined filled">play_arrow</span> Start Workout
  </button>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;">
    <button class="btn-secondary" onclick="showPage('templates')"><span class="material-symbols-outlined">view_quilt</span> Templates</button>
    <button class="btn-secondary" onclick="showPage('workout')"><span class="material-symbols-outlined">add_circle</span> Add Exercise</button>
  </div>
  <button class="btn-secondary" style="width:100%;margin-bottom:20px;" onclick="promptBodyWeight()"><span class="material-symbols-outlined">scale</span> Log Body Weight</button>

  <div class="card">
    <h3 style="font-size:12px;font-weight:700;letter-spacing:.05em;color:var(--on-surface-variant);margin:0 0 12px;">WEEKLY STATS</h3>
    <div style="display:flex;justify-content:space-between;align-items:end;border-bottom:1px solid rgba(255,255,255,0.06);padding-bottom:14px;margin-bottom:12px;">
      <div>
        <span style="font-size:32px;font-weight:800;">${streak} <span style="font-size:16px;color:var(--on-surface-variant);font-weight:400;">days</span></span>
        <div style="font-size:13px;color:var(--primary);display:flex;align-items:center;gap:4px;">🔥 Current Streak</div>
      </div>
    </div>
    <div>
      <span style="font-size:20px;font-weight:700;">${vol.toLocaleString()} <span style="font-size:13px;color:var(--on-surface-variant);font-weight:400;">kg</span></span>
      <div style="font-size:12px;color:var(--on-surface-variant);">Total Volume (all time)</div>
      <div style="display:flex;align-items:end;gap:4px;height:48px;margin-top:12px;">
        ${last7DaysVolumes().map(v => {
          const max = Math.max(...last7DaysVolumes(), 1);
          const h = Math.max(6, Math.round((v / max) * 100));
          return `<div style="flex:1;height:${h}%;border-radius:2px 2px 0 0;background:${v > 0 ? 'linear-gradient(180deg,#b6c4ff,#542ab0)' : 'var(--surface-container-high)'};"></div>`;
        }).join('')}
      </div>
    </div>
  </div>`;
}

function promptBodyWeight() {
  const kg = prompt('Enter body weight (kg):');
  if (kg !== null) logBodyWeight(parseFloat(kg));
}

function renderWorkoutPage() {
  const el = document.getElementById('page-workout');
  const session = state.session;
  if (!session) {
    el.innerHTML = `
    <div class="card" style="text-align:center;padding:40px 20px;margin-bottom:16px;">
      <span class="material-symbols-outlined" style="font-size:40px;color:var(--on-surface-variant);">fitness_center</span>
      <p style="color:var(--on-surface-variant);margin:12px 0 20px;">No workout in progress.</p>
      <button class="btn-primary" onclick="startWorkout(null)"><span class="material-symbols-outlined filled">play_arrow</span> Start Empty Workout</button>
    </div>
    <h3 style="font-size:12px;font-weight:700;letter-spacing:.05em;color:var(--on-surface-variant);margin:0 0 12px;">OR PICK A TEMPLATE</h3>
    ${TEMPLATES.map(t => `<div class="card" style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;cursor:pointer;" onclick="startWorkout('${t.id}')">
      <div><div style="font-weight:600;">${t.name}</div><div style="font-size:12px;color:var(--on-surface-variant);">${t.desc}</div></div>
      <span class="material-symbols-outlined" style="color:var(--primary);">chevron_right</span>
    </div>`).join('')}`;
    return;
  }

  const totalVol = session.exercises.reduce((sum, ex) => sum + ex.sets.reduce((s, set) => s + (set.done ? set.kg * set.reps : 0), 0), 0);
  const elapsedMin = Math.floor((Date.now() - new Date(session.startedAt).getTime()) / 60000);

  el.innerHTML = `
  <div class="card" style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;">
    <div>
      <div style="font-size:12px;color:var(--on-surface-variant);font-weight:700;letter-spacing:.05em;">${session.name.toUpperCase()}</div>
      <div style="font-size:20px;font-weight:700;">⏱ ${elapsedMin}m</div>
    </div>
    <div style="text-align:right;">
      <div style="font-size:12px;color:var(--on-surface-variant);font-weight:700;letter-spacing:.05em;">VOLUME</div>
      <div style="font-size:20px;font-weight:700;">${totalVol.toLocaleString()} <span style="font-size:12px;font-weight:400;">kg</span></div>
    </div>
  </div>

  ${session.exercises.map((ex, exIdx) => `
    <div class="card" style="margin-bottom:14px;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <div><div style="font-weight:700;">${ex.name}</div><div style="font-size:12px;color:var(--primary);">${ex.muscle}</div></div>
        <button onclick="removeExerciseFromSession(${exIdx})" style="color:var(--on-surface-variant);"><span class="material-symbols-outlined">delete</span></button>
      </div>
      <div style="display:grid;grid-template-columns:32px 1fr 1fr 40px;gap:8px;font-size:11px;color:var(--on-surface-variant);font-weight:700;margin-bottom:6px;padding:0 4px;">
        <span>SET</span><span>KG</span><span>REPS</span><span></span>
      </div>
      ${ex.sets.map((s, setIdx) => `
        <div style="display:grid;grid-template-columns:32px 1fr 1fr 40px;gap:8px;align-items:center;margin-bottom:6px;${s.done ? 'opacity:0.6;' : ''}">
          <span style="text-align:center;color:var(--on-surface-variant);">${setIdx + 1}</span>
          <input type="number" value="${s.kg}" onchange="updateSet(${exIdx},${setIdx},'kg',this.value)"/>
          <input type="number" value="${s.reps}" onchange="updateSet(${exIdx},${setIdx},'reps',this.value)"/>
          <button onclick="toggleSetDone(${exIdx},${setIdx})" style="width:36px;height:36px;border-radius:50%;border:2px solid ${s.done ? 'var(--primary)' : 'var(--outline-variant)'};background:${s.done ? 'var(--primary)' : 'transparent'};display:flex;align-items:center;justify-content:center;margin:0 auto;">
            <span class="material-symbols-outlined filled" style="font-size:18px;color:${s.done ? '#00113a' : 'transparent'};">check</span>
          </button>
        </div>`).join('')}
      <button class="btn-secondary" style="width:100%;height:44px;margin-top:8px;" onclick="addSet(${exIdx})">+ ADD SET</button>
    </div>
  `).join('')}

  <button class="btn-secondary" style="width:100%;margin-bottom:10px;" onclick="showExercisePicker()">
    <span class="material-symbols-outlined">add</span> Add Exercise
  </button>
  <button class="btn-primary" style="margin-bottom:10px;" onclick="finishWorkout()">
    <span class="material-symbols-outlined filled">check_circle</span> Finish Workout
  </button>
  <button style="width:100%;text-align:center;color:var(--error);font-size:13px;padding:8px;" onclick="discardWorkout()">Discard Workout</button>
  `;
}

function showExercisePicker() {
  const grouped = MUSCLE_GROUPS.map(m => `<optgroup label="${m}">${EXERCISES.filter(e => e.muscle === m).map(e => `<option value="${e.id}">${e.name}</option>`).join('')}</optgroup>`).join('');
  const picker = document.getElementById('exercisePicker');
  picker.innerHTML = grouped;
  document.getElementById('exercisePickerModal').style.display = 'flex';
}
function closeExercisePicker() {
  document.getElementById('exercisePickerModal').style.display = 'none';
}
function confirmAddExercise() {
  const id = document.getElementById('exercisePicker').value;
  addExerciseToSession(id);
  closeExercisePicker();
}

function renderTemplates() {
  const el = document.getElementById('page-templates');
  el.innerHTML = `
  <h3 style="font-size:12px;font-weight:700;letter-spacing:.05em;color:var(--on-surface-variant);margin:0 0 12px;">WORKOUT TEMPLATES</h3>
  ${TEMPLATES.map(t => `
    <div class="card" style="margin-bottom:12px;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <div>
          <div style="font-weight:700;font-size:16px;">${t.name}</div>
          <div style="font-size:12px;color:var(--on-surface-variant);">${t.desc}</div>
        </div>
        <span class="material-symbols-outlined" style="color:var(--primary);font-size:32px;">fitness_center</span>
      </div>
      <div style="font-size:12px;color:var(--on-surface-variant);margin-bottom:12px;">${t.exerciseIds.map(id => EXERCISES.find(e => e.id === id).name).join(' · ')}</div>
      <button class="btn-primary" style="height:44px;font-size:14px;" onclick="startWorkout('${t.id}')">Start This Workout</button>
    </div>
  `).join('')}`;
}

function renderProgress() {
  const el = document.getElementById('page-progress');
  const totalWorkouts = state.history.length;
  const vol = totalVolumeAllTime();
  const streak = currentStreak();
  const recentBW = state.bodyWeight[0];
  const weeks = last7DaysVolumes();
  const maxW = Math.max(...weeks, 1);

  el.innerHTML = `
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:16px;">
    <div class="card" style="text-align:center;">
      <div style="font-size:26px;font-weight:800;">${totalWorkouts}</div>
      <div style="font-size:11px;color:var(--on-surface-variant);font-weight:700;">WORKOUTS</div>
    </div>
    <div class="card" style="text-align:center;">
      <div style="font-size:26px;font-weight:800;">${streak}</div>
      <div style="font-size:11px;color:var(--on-surface-variant);font-weight:700;">DAY STREAK</div>
    </div>
    <div class="card" style="text-align:center;">
      <div style="font-size:26px;font-weight:800;">${vol.toLocaleString()}</div>
      <div style="font-size:11px;color:var(--on-surface-variant);font-weight:700;">TOTAL KG LIFTED</div>
    </div>
    <div class="card" style="text-align:center;">
      <div style="font-size:26px;font-weight:800;">${recentBW ? recentBW.kg : '—'}</div>
      <div style="font-size:11px;color:var(--on-surface-variant);font-weight:700;">LATEST WEIGHT (KG)</div>
    </div>
  </div>

  <div class="card" style="margin-bottom:16px;">
    <h3 style="font-size:12px;font-weight:700;letter-spacing:.05em;color:var(--on-surface-variant);margin:0 0 16px;">VOLUME — LAST 7 DAYS</h3>
    <div style="display:flex;align-items:end;gap:8px;height:100px;">
      ${weeks.map((v, i) => {
        const d = new Date(); d.setDate(d.getDate() - (6 - i));
        const h = Math.max(4, Math.round((v / maxW) * 100));
        return `<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:6px;">
          <div style="width:100%;height:${h}px;border-radius:4px 4px 0 0;background:${v > 0 ? 'linear-gradient(180deg,#b6c4ff,#542ab0)' : 'var(--surface-container-high)'};"></div>
          <span style="font-size:10px;color:var(--on-surface-variant);">${d.toLocaleDateString(undefined, { weekday: 'short' })[0]}</span>
        </div>`;
      }).join('')}
    </div>
  </div>

  <h3 style="font-size:12px;font-weight:700;letter-spacing:.05em;color:var(--on-surface-variant);margin:0 0 12px;">WORKOUT HISTORY</h3>
  ${state.history.length === 0 ? `<p style="color:var(--on-surface-variant);font-size:14px;">No workouts logged yet. Finish a workout to see it here.</p>` :
    state.history.slice(0, 20).map(w => `
    <div class="card" style="margin-bottom:10px;display:flex;justify-content:space-between;align-items:center;">
      <div>
        <div style="font-weight:600;">${w.name}</div>
        <div style="font-size:12px;color:var(--on-surface-variant);">${new Date(w.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · ${Math.round(w.durationSec / 60)}min · ${w.exercises.length} exercises</div>
      </div>
      <div style="text-align:right;">
        <div style="font-weight:700;color:var(--primary);">${w.totalVolume.toLocaleString()} kg</div>
      </div>
    </div>`).join('')}

  <button class="btn-secondary" style="width:100%;margin-top:8px;" onclick="promptBodyWeight()"><span class="material-symbols-outlined">scale</span> Log Body Weight</button>
  `;
}

function renderBody() {
  const el = document.getElementById('page-body');
  el.innerHTML = `
  <h3 style="font-size:12px;font-weight:700;letter-spacing:.05em;color:var(--on-surface-variant);margin:0 0 12px;">MUSCLE RECOVERY</h3>
  ${MUSCLE_GROUPS.map(m => {
    const s = muscleStatus(m);
    const last = state.lastTrained[m];
    const ready = s.status === 'READY';
    return `<div class="glass-card" style="border-radius:24px;padding:16px;display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
      <div>
        <div style="font-weight:700;font-size:16px;">${m}</div>
        <div style="font-size:12px;color:var(--on-surface-variant);display:flex;align-items:center;gap:4px;">
          <span class="material-symbols-outlined" style="font-size:14px;">history</span>
          ${last ? 'Last trained: ' + new Date(last).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : 'Not trained yet'}
        </div>
      </div>
      <div style="text-align:right;">
        <div style="font-size:11px;font-weight:700;letter-spacing:.05em;color:${ready ? 'var(--success)' : 'var(--tertiary)'};">${s.status}</div>
        <div style="font-size:11px;color:var(--on-surface-variant);">${s.detail}</div>
      </div>
    </div>`;
  }).join('')}

  <h3 style="font-size:12px;font-weight:700;letter-spacing:.05em;color:var(--on-surface-variant);margin:20px 0 12px;">BODY WEIGHT LOG</h3>
  <button class="btn-secondary" style="width:100%;margin-bottom:12px;" onclick="promptBodyWeight()"><span class="material-symbols-outlined">add</span> Log Body Weight</button>
  ${state.bodyWeight.length === 0 ? `<p style="color:var(--on-surface-variant);font-size:14px;">No entries yet.</p>` :
    state.bodyWeight.slice(0, 15).map(b => `<div class="card" style="margin-bottom:8px;display:flex;justify-content:space-between;"><span style="color:var(--on-surface-variant);font-size:13px;">${new Date(b.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</span><span style="font-weight:700;">${b.kg} kg</span></div>`).join('')}
  `;
}

/* ---------- init ---------- */
window.addEventListener('DOMContentLoaded', () => {
  const initial = (location.hash || '#home').replace('#', '');
  showPage(['home', 'workout', 'templates', 'progress', 'body'].includes(initial) ? initial : 'home');
  setInterval(() => { if (state.session) renderWorkoutPage(); }, 30000);

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('service-worker.js').catch(() => {});
  }
});
