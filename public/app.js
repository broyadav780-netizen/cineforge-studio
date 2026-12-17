(() => {
  const form = document.querySelector('#plan-form');
  const scriptInput = document.querySelector('#script');
  const count = document.querySelector('#char-count');
  const button = document.querySelector('#generate-button');
  const errorBox = document.querySelector('#form-error');
  const saveDraftToggle = document.querySelector('#save-draft');
  const draftStatus = document.querySelector('#draft-status');
  const draftKey = 'cineforge-screenplay-draft-v1';
  let draftTimer;
  const results = document.querySelector('#results');
  const tabContent = document.querySelector('#tab-content');
  let currentPlan = null;
  let activeTab = 'scenes';
  let apiAvailable = false;
  let healthReady;
  let databaseAvailable = false;

  const esc = (value = '') => String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  const format = (value = '') => esc(value).replace(/\n/g, '<br>');
  const empty = (value, fallback = 'Not specified') => value ? esc(value) : fallback;

  function updateCount() { count.textContent = `${scriptInput.value.length.toLocaleString()} / 100,000`; }

  function saveDraft() {
    clearTimeout(draftTimer);
    if (!saveDraftToggle.checked) {
      try { localStorage.removeItem(draftKey); draftStatus.textContent = 'Device draft removed.'; }
      catch { draftStatus.textContent = 'Browser storage is unavailable; no device draft was saved.'; }
      return;
    }
    const fields = Object.fromEntries(['title', 'genre', 'budget', 'script', 'notes'].map((id) => [id, document.querySelector(`#${id}`).value]));
    try {
      localStorage.setItem(draftKey, JSON.stringify({ version: 1, updatedAt: new Date().toISOString(), fields }));
      draftStatus.textContent = `Draft saved on this device at ${new Date().toLocaleTimeString()}.`;
    } catch {
      draftStatus.textContent = 'Could not save this draft. Check available browser storage.';
    }
  }

  function scheduleDraftSave() {
    if (!saveDraftToggle.checked) return;
    clearTimeout(draftTimer);
    draftStatus.textContent = 'Saving draft…';
    draftTimer = setTimeout(saveDraft, 500);
  }

  function restoreDraft() {
    try {
      const saved = JSON.parse(localStorage.getItem(draftKey) || 'null');
      if (!saved || saved.version !== 1 || !saved.fields || typeof saved.fields !== 'object' || Array.isArray(saved.fields)) return;
      const limits = { title: 100, genre: 80, budget: 80, script: 100_000, notes: 2_000 };
      for (const [id, max] of Object.entries(limits)) {
        const value = saved.fields[id];
        if (typeof value === 'string' && value.length <= max) document.querySelector(`#${id}`).value = value;
      }
      saveDraftToggle.checked = true;
      updateCount();
      draftStatus.textContent = 'Saved device draft restored. It stays in this browser until you remove it.';
    } catch {
      draftStatus.textContent = 'A saved device draft could not be read.';
    }
  }

  function renderScenes(plan) {
    return plan.scenes.map((scene) => `<article class="scene-card"><div class="scene-card-top"><span class="scene-index">SCENE ${String(scene.number).padStart(2, '0')}</span><span class="scene-time">${esc(scene.time)}</span></div><h3>${esc(scene.heading)}</h3><p class="scene-action">${format(scene.action)}</p><div class="scene-tags">${scene.characters.map((name) => `<span>${esc(name)}</span>`).join('')}<span>${esc(scene.mood)}</span></div><div class="detail-block"><h4>Coverage plan</h4><div class="shot-list">${scene.shots.map((shot) => `<div class="shot-row"><span>${esc(shot.setup)}</span><div><b>${esc(shot.angle)}</b><small>${esc(shot.lens)} · ${esc(shot.movement)}</small></div><p>${esc(shot.purpose)}</p></div>`).join('')}</div></div><div class="scene-two-col"><div class="detail-block"><h4>Performance direction</h4>${scene.dialogueDirection.map((line) => `<p class="small-copy"><b>${esc(line.character)}</b> — ${esc(line.direction)}</p>`).join('')}</div><div class="detail-block"><h4>Wardrobe &amp; sound</h4><p class="small-copy"><b>Wardrobe</b> — ${esc(scene.wardrobe)}</p><p class="small-copy"><b>Sound</b> — ${esc(scene.sound)}</p></div></div><details class="prompt-details"><summary>View generation prompt</summary><p>${esc(scene.generationPrompt)}</p></details></article>`).join('');
  }

  function renderCast(plan) {
    return `<div class="cast-intro"><span class="cast-symbol">✳</span><div><h3>Original fictional cast</h3><p>Each character has a fixed reference lock for visual and vocal continuity. No real-person likeness is used.</p></div></div>${plan.characters.map((actor, index) => `<article class="character-card"><div class="character-head"><span class="character-number">0${index + 1}</span><div><h3>${esc(actor.name)}</h3><p>${esc(actor.age)} · ${esc(actor.background)}</p></div><span class="lock-pill">LOCKED</span></div><div class="character-grid"><div><h4>FACE &amp; BODY</h4><p>${esc(actor.faceAndBody)}</p></div><div><h4>VOICE</h4><p>${esc(actor.voice)}</p></div><div><h4>PERSONALITY · DRAFT</h4><p>${esc(actor.personality)}</p></div><div><h4>EMOTIONAL ARC · DRAFT</h4><p>${esc(actor.emotionalArc)}</p></div><div><h4>RELATIONSHIPS · SCRIPT CUES</h4><p>${actor.relationships.map(esc).join('<br>')}</p></div><div><h4>SMALL HABIT</h4><p>${esc(actor.habit)}</p></div><div><h4>WHY THIS FITS</h4><p>${esc(actor.fit)}</p></div></div><div class="bible-lock">${esc(actor.lock)}</div></article>`).join('')}`;
  }

  function renderLocations(plan) {
    return plan.locations.map((location) => `<article class="location-card"><div class="location-art"><span>LOCATION<br>0${location.scene}</span><i>⌖</i></div><div class="location-copy"><div class="scene-card-top"><span class="scene-index">SCENE ${String(location.scene).padStart(2, '0')}</span><span class="scene-time">${esc(location.time)}</span></div><h3>${esc(location.scriptedLocation)}</h3><p class="location-city">${esc(location.city)}</p><p>${esc(location.why)}</p><div class="location-facts"><div><b>SEASON</b><span>${esc(location.season)}</span></div><div><b>LIGHT</b><span>${esc(location.lighting)}</span></div><div><b>PRACTICAL</b><span>${esc(location.practical)}</span></div></div></div></article>`).join('');
  }

  function renderContinuity(plan) {
    return `<div class="continuity-intro"><p class="eyebrow">PRE-FLIGHT REVIEW</p><h3>Check the cut before the camera rolls.</h3><p>Use these flags as a hand-off to the director, script supervisor, and production team.</p></div><div class="check-list">${plan.consistency.checks.map((check, index) => `<div class="check-item"><span class="check-icon ${check.result.startsWith('PASS') ? 'pass' : 'review'}">${check.result.startsWith('PASS') ? '✓' : '!'}</span><div><h4>${esc(check.check)}</h4><p>${esc(check.result)}</p></div><span class="check-number">0${index + 1}</span></div>`).join('')}</div><div class="cast-map"><h4>CAST BY SCENE</h4>${plan.consistency.castByScene.map((row) => `<p><b>Scene ${String(row.scene).padStart(2, '0')}</b><span>${row.characters.map(esc).join(' · ')}</span></p>`).join('')}</div><div class="continuity-note"><b>Continuity note</b><p>Location matches and seasons are planning suggestions. Confirm real-world access, permits, crowd levels, sound, weather, and wardrobe changes with a local scout and script supervisor.</p></div>`;
  }

  function renderTab() {
    if (!currentPlan) return;
    const renderers = { scenes: renderScenes, characters: renderCast, locations: renderLocations, continuity: renderContinuity };
    tabContent.innerHTML = renderers[activeTab](currentPlan);
    const tabId = `tab-${activeTab}`;
    tabContent.setAttribute('aria-labelledby', tabId);
    document.querySelectorAll('.tab').forEach((tab) => {
      const selected = tab.dataset.tab === activeTab;
      tab.classList.toggle('active', selected);
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
    });
  }

  function renderPlan(plan) {
    currentPlan = plan;
    activeTab = 'scenes';
    document.querySelector('#empty-state').hidden = true;
    results.hidden = false;
    document.querySelector('#plan-title').textContent = plan.title;
    document.querySelector('#plan-summary').textContent = plan.summary;
    document.querySelector('#genre-chip').textContent = plan.genre.toUpperCase();
    document.querySelector('#budget-chip').textContent = plan.budget.toUpperCase();
    document.querySelector('#plan-mode').textContent = plan.mode === 'ai-assisted' ? 'AI-ASSISTED PLAN' : 'STRUCTURED HEURISTIC PLAN';
    document.querySelector('#scene-count').textContent = plan.scenes.length;
    document.querySelector('#cast-count').textContent = plan.characters.length;
    document.querySelector('#location-count').textContent = plan.locations.length;
    document.querySelector('#provenance-content').innerHTML = `<p><b>${esc(plan.provenance.label)}</b></p><p>${esc(plan.provenance.standard)}</p><p>${esc(plan.provenance.note)}</p><p class="provenance-stamp">${esc(plan.provenance.generator)} · ${esc(new Date(plan.provenance.createdAt).toLocaleString())}</p>`;
    renderTab();
    document.querySelector('#save-plan-button').disabled = !databaseAvailable;
    results.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function databaseHeaders(extra = {}) {
    return { ...extra, authorization: `Bearer ${document.querySelector('#database-key').value.trim()}` };
  }

  async function databaseRequest(path, options = {}) {
    const response = await fetch(path, { ...options, headers: databaseHeaders(options.headers || {}) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Database request failed.');
    return data;
  }

  async function refreshSavedPlans() {
    const data = await databaseRequest('/api/projects');
    const select = document.querySelector('#saved-plans');
    select.innerHTML = '<option value="">Choose a saved plan</option>' + data.projects.map((project) => `<option value="${esc(project.id)}">${esc(project.title)} · ${esc(new Date(project.created_at).toLocaleDateString())}</option>`).join('');
    document.querySelector('#database-status').textContent = `${data.projects.length} saved plan${data.projects.length === 1 ? '' : 's'} available (most recent 50).`;
    updateSavedSelection();
  }

  function updateSavedSelection() {
    const selected = Boolean(document.querySelector('#saved-plans').value);
    document.querySelector('#load-plan-button').disabled = !selected;
    document.querySelector('#delete-plan-button').disabled = !selected;
  }

  async function withDatabaseFeedback(action) {
    const status = document.querySelector('#database-status');
    try { await action(); }
    catch (error) { status.textContent = error.message || 'Database request failed.'; }
  }

  async function saveCurrentPlan() {
    if (!currentPlan) return;
    const data = await databaseRequest('/api/projects', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ plan: currentPlan }) });
    document.querySelector('#database-status').textContent = `Saved “${data.project.title}” to the connected database.`;
    await refreshSavedPlans();
    document.querySelector('#saved-plans').value = data.project.id;
    updateSavedSelection();
  }

  async function loadSavedPlan() {
    const id = document.querySelector('#saved-plans').value;
    if (!id) return;
    const data = await databaseRequest(`/api/projects/${encodeURIComponent(id)}`);
    renderPlan(data.project.plan);
    document.querySelector('#database-status').textContent = `Loaded “${data.project.title}”.`;
  }

  async function deleteSavedPlan() {
    const select = document.querySelector('#saved-plans');
    if (!select.value || !confirm('Permanently delete this saved plan from the database?')) return;
    await databaseRequest(`/api/projects/${encodeURIComponent(select.value)}`, { method: 'DELETE' });
    await refreshSavedPlans();
    document.querySelector('#database-status').textContent = 'Saved plan deleted.';
  }

  async function submitPlan(event) {
    event.preventDefault();
    errorBox.hidden = true;
    if (!form.reportValidity()) return;
    if (scriptInput.value.trim().length < 30) {
      errorBox.textContent = 'Add a little more screenplay text (at least 30 characters).';
      errorBox.hidden = false;
      scriptInput.focus();
      return;
    }
    button.disabled = true;
    button.innerHTML = '<span>Breaking down your script…</span><span class="spinner" aria-hidden="true"></span>';
    try {
      const payload = Object.fromEntries(new FormData(form).entries());
      await healthReady;
      let data;
      if (apiAvailable) {
        const response = await fetch('/api/plan', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
        data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Something went wrong while building the plan.');
      } else {
        const { buildPlan } = await import('./local-planner.mjs');
        data = { plan: buildPlan(payload) };
      }
      renderPlan(data.plan);
    } catch (error) {
      errorBox.textContent = error.message || 'Could not reach the planning service. Check that the backend is running.';
      errorBox.hidden = false;
    } finally {
      button.disabled = false;
      button.innerHTML = '<span>Build production plan</span><span aria-hidden="true">↗</span>';
    }
  }

  function exportPlan() {
    if (!currentPlan) return;
    const body = `# ${currentPlan.title}\n\n> ${currentPlan.provenance.label} · ${currentPlan.genre} · ${currentPlan.budget}\n\n${currentPlan.summary}\n\n## Character Bible\n${currentPlan.characters.map((actor) => `### ${actor.name}\n- Age / background: ${actor.age}; ${actor.background}\n- Face & body: ${actor.faceAndBody}\n- Voice: ${actor.voice}\n- Personality (draft): ${actor.personality}\n- Emotional arc (draft): ${actor.emotionalArc}\n- Relationships: ${actor.relationships.join('; ')}\n- Habit: ${actor.habit}\n- Why this role fits: ${actor.fit}\n- Bible lock: ${actor.lock}`).join('\n\n')}\n\n## Scenes\n${currentPlan.scenes.map((scene) => `### Scene ${scene.number}: ${scene.heading}\n**Mood:** ${scene.mood} · **Characters:** ${scene.characters.join(', ')}\n\n${scene.action}\n\n${scene.shots.map((shot) => `- ${shot.setup}: ${shot.angle}, ${shot.lens}, ${shot.movement}. ${shot.purpose}`).join('\n')}\n\n**Generation prompt:** ${scene.generationPrompt}\n\n**Sound:** ${scene.sound}`).join('\n\n')}\n\n## Locations\n${currentPlan.locations.map((location) => `- Scene ${location.scene}: ${location.scriptedLocation}, ${location.city}. ${location.why} Practical: ${location.practical}`).join('\n')}\n\n## Provenance\n${currentPlan.provenance.label}. ${currentPlan.provenance.standard}\n`;
    const blob = new Blob([body], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${currentPlan.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'cineforge-plan'}.md`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const sample = `INT. OLD CAFE - NIGHT\nRain trails down the window. MAYA, 32, folds a paper napkin into smaller and smaller squares. ARUN enters, carrying a soaked canvas bag.\n\nMAYA\nYou came back.\n\nARUN\nI said I would. I just didn't say when.\n\nEXT. CAFE ALLEY - NIGHT\nMaya steps into the rain. Arun stays under the awning, watching her decide whether to turn around.`;

  scriptInput.addEventListener('input', updateCount);
  form.addEventListener('input', scheduleDraftSave);
  form.addEventListener('change', scheduleDraftSave);
  saveDraftToggle.addEventListener('change', saveDraft);
  form.addEventListener('submit', submitPlan);
  document.querySelector('#sample-button').addEventListener('click', () => {
    if (!scriptInput.value || confirm('Replace the screenplay field with the sample scene?')) {
      scriptInput.value = sample;
      document.querySelector('#title').value = 'The Return';
      document.querySelector('#genre').value = 'Drama';
      document.querySelector('#budget').value = 'Microbudget';
      updateCount();
      scheduleDraftSave();
    }
  });
  restoreDraft();
  document.querySelectorAll('.tab').forEach((tab) => tab.addEventListener('click', () => { activeTab = tab.dataset.tab; renderTab(); }));
  document.querySelector('#export-button').addEventListener('click', exportPlan);
  document.querySelector('#save-plan-button').addEventListener('click', () => withDatabaseFeedback(saveCurrentPlan));
  document.querySelector('#refresh-plans-button').addEventListener('click', () => withDatabaseFeedback(refreshSavedPlans));
  document.querySelector('#load-plan-button').addEventListener('click', () => withDatabaseFeedback(loadSavedPlan));
  document.querySelector('#delete-plan-button').addEventListener('click', () => withDatabaseFeedback(deleteSavedPlan));
  document.querySelector('#saved-plans').addEventListener('change', updateSavedSelection);

  healthReady = fetch('/api/health').then((response) => {
    if (!response.ok) throw new Error('No planning API');
    return response.json();
  }).then((data) => {
    apiAvailable = Boolean(data.ok);
    databaseAvailable = Boolean(data.database);
    document.querySelector('#database-controls').hidden = !databaseAvailable;
    document.querySelector('#service-status').textContent = apiAvailable ? `Connected · ${data.planner}` : 'Browser planner';
    document.querySelector('.privacy-note span:last-child').textContent = data.planner?.startsWith('OpenAI') ? 'AI-assisted mode sends your script to the server-configured OpenAI API. Do not submit confidential work unless this is appropriate.' : 'Local mode sends your script to this server for planning. Use a private deployment for confidential material.';
  }).catch(() => {
    apiAvailable = false;
    databaseAvailable = false;
    document.querySelector('#service-status').textContent = 'Static demo · browser planner';
    document.querySelector('.privacy-note span:last-child').textContent = 'Static demo builds your plan in this browser. Script text is not sent to a backend.';
  });
  updateCount();
  window.CineForgeUI = { renderPlan, renderTab, submitPlan, exportPlan, getPlan: () => currentPlan };
})();




