async function load() {
  const s = await fetch('/settings').then(r=>r.json()).then(r=>r.settings);
  document.getElementById('adminToken').value = localStorage.getItem('adminToken') || (s.adminToken || '');
  document.getElementById('defaultKeepTab').value = s.defaultKeepTab ? 'true' : 'false';
  document.getElementById('defaultCloseDelayMinutes').value = s.defaultCloseDelayMinutes || 0;
  document.getElementById('pollIntervalSeconds').value = s.pollIntervalSeconds || 2;
  document.getElementById('allowedActions').value = (s.allowedActions||[]).join(',');

  refreshQueue();
  refreshHistory();
}

async function refreshQueue(){
  const q = await fetch('/queue').then(r=>r.json());
  document.getElementById('queuePre').textContent = JSON.stringify(q, null, 2);
}

async function refreshHistory(){
  const h = await fetch('/history').then(r=>r.json());
  document.getElementById('historyPre').textContent = JSON.stringify(h, null, 2);
}

document.getElementById('settingsForm').addEventListener('submit', async (e)=>{
  e.preventDefault();
  const payload = {
    adminToken: document.getElementById('adminToken').value || '',
    defaultKeepTab: document.getElementById('defaultKeepTab').value === 'true',
    defaultCloseDelayMinutes: Number(document.getElementById('defaultCloseDelayMinutes').value || 0),
    pollIntervalSeconds: Number(document.getElementById('pollIntervalSeconds').value || 2),
    allowedActions: document.getElementById('allowedActions').value.split(',').map(s=>s.trim()).filter(Boolean),
  };
  const token = localStorage.getItem('adminToken') || '';
  const headers = {'Content-Type':'application/json'};
  if (token) headers['x-admin-token'] = token;
  const res = await fetch('/settings', { method: 'POST', headers, body: JSON.stringify(payload) }).then(r=>r.json());
  alert('Saved');
  refreshQueue();
});

document.getElementById('discardNext').addEventListener('click', async ()=>{
  const token = localStorage.getItem('adminToken') || '';
  const res = await fetch('/discardNext', { method: 'POST', headers: token ? {'x-admin-token': token} : {} }).then(r=>r.json());
  alert(JSON.stringify(res));
  refreshQueue();
  refreshHistory();
});

document.getElementById('clearQueue').addEventListener('click', async ()=>{
  const token = localStorage.getItem('adminToken') || '';
  const res = await fetch('/clear', { method: 'POST', headers: token ? {'x-admin-token': token} : {} }).then(r=>r.json());
  alert(JSON.stringify(res));
  refreshQueue();
});

document.getElementById('clearHistory').addEventListener('click', async ()=>{
  const token = localStorage.getItem('adminToken') || '';
  const res = await fetch('/history/clear', { method: 'POST', headers: token ? {'x-admin-token': token} : {} }).then(r=>r.json());
  alert(JSON.stringify(res));
  refreshHistory();
});

// save admin token in localStorage for use in protected calls
document.getElementById('adminToken').addEventListener('change', (e)=>{
  localStorage.setItem('adminToken', e.target.value || '');
});

load().catch(err=>{ console.error(err); alert('Failed to load admin UI'); });
