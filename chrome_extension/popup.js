const API_BASE = 'http://127.0.0.1:5000/api';

async function fetchStatus() {
  const badge = document.getElementById('connBadge');
  const activityEl = document.getElementById('activityText');
  const logBox = document.getElementById('logBox');

  try {
    const [bRes, aRes] = await Promise.all([
      fetch(`${API_BASE}/browser-agent/status`).then(r => r.json()),
      fetch(`${API_BASE}/analytics/overview`).then(r => r.json()),
    ]);

    if (bRes?.success && bRes.status) {
      const s = bRes.status;
      badge.textContent = s.connected ? 'Connected' : 'Ready';
      badge.classList.remove('offline');
      activityEl.textContent = s.activity || 'Idle';

      const logs = Array.isArray(s.action_log) ? s.action_log.slice(-10) : [];
      logBox.innerHTML = logs.length
        ? logs.map(line => {
            const isWarn = /need your input|error|stopped|login|paused/i.test(line);
            const color = isWarn ? '#B45309' : '#1F2937';
            return `<div style="color:${color};padding:2px 0;border-bottom:1px dashed #F3F4F6;">${escapeHtml(line)}</div>`;
          }).join('')
        : '<div>No recent actions yet.</div>';
      logBox.scrollTop = logBox.scrollHeight;

      const bp = s.batch_progress;
      const batchBox = document.getElementById('batchBox');
      if (bp && bp.total > 0) {
        batchBox.style.display = 'block';
        const pct = Math.round((bp.current / Math.max(1, bp.total)) * 100);
        document.getElementById('batchText').textContent = `Batch ${bp.current}/${bp.total}: ${bp.current_job || ''}${bp.current_company ? ' @ ' + bp.current_company : ''}`;
        document.getElementById('batchFill').style.width = `${pct}%`;
      } else {
        batchBox.style.display = 'none';
      }
    }

    if (aRes?.success && aRes.analytics) {
      const a = aRes.analytics;
      document.getElementById('statJobs').textContent = a.total_jobs ?? 0;
      document.getElementById('statApproved').textContent = a.snapshots_by_state?.USER_APPROVED ?? 0;
      document.getElementById('statSubmitted').textContent = a.snapshots_by_state?.SUBMISSION_VERIFIED ?? 0;
    }
  } catch (err) {
    badge.textContent = 'Offline';
    badge.classList.add('offline');
    activityEl.textContent = 'Karyanande AI local server not reachable on 127.0.0.1:5000';
  }
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

async function postAction(endpoint) {
  try {
    await fetch(`${API_BASE}${endpoint}`, { method: 'POST' });
    await fetchStatus();
  } catch (e) {
    document.getElementById('msgNote').textContent = 'Failed to reach local server.';
  }
}

document.getElementById('btnPause').addEventListener('click', () => postAction('/browser-agent/pause'));
document.getElementById('btnResume').addEventListener('click', () => postAction('/browser-agent/resume'));
document.getElementById('btnStop').addEventListener('click', () => postAction('/browser-agent/stop'));

async function getTargetJobTab() {
  const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (activeTab?.url && activeTab.url.startsWith('http') && !activeTab.url.includes('127.0.0.1:5000') && !activeTab.url.includes('localhost:5000')) {
    return activeTab;
  }
  const allTabs = await chrome.tabs.query({ currentWindow: true });
  const extTab = allTabs.reverse().find(
    t => t.url && t.url.startsWith('http') && !t.url.includes('127.0.0.1:5000') && !t.url.includes('localhost:5000')
  );
  return extTab || activeTab;
}

document.getElementById('btnAutoFillTab').addEventListener('click', async () => {
  const note = document.getElementById('msgNote');
  try {
    const tab = await getTargetJobTab();
    if (!tab?.url || !tab.url.startsWith('http') || tab.url.includes('127.0.0.1:5000') || tab.url.includes('localhost:5000')) {
      note.textContent = 'Open a job application page tab first.';
      return;
    }
    note.textContent = 'Starting Auto-Fill on current tab...';
    const res = await fetch(`${API_BASE}/browser-agent/fill-active-tab`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: tab.url }),
    }).then(r => r.json());
    if (res?.success) {
      note.textContent = res.message || 'Auto-Fill running on current tab!';
      await fetchStatus();
    } else {
      note.textContent = res?.error || 'Could not start Auto-Fill.';
    }
  } catch (e) {
    note.textContent = 'Error starting Auto-Fill from extension.';
  }
});

document.getElementById('btnOpenUI').addEventListener('click', () => {
  chrome.tabs.create({ url: 'http://127.0.0.1:5000/#/browser' });
});

document.getElementById('btnSendTab').addEventListener('click', async () => {
  const note = document.getElementById('msgNote');
  try {
    const tab = await getTargetJobTab();
    if (!tab?.url || !tab.url.startsWith('http') || tab.url.includes('127.0.0.1:5000') || tab.url.includes('localhost:5000')) {
      note.textContent = 'Open a valid job posting tab first.';
      return;
    }
    note.textContent = 'Sending URL to Karyanande AI...';
    const res = await fetch(`${API_BASE}/scrape/mcp-url`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: tab.url }),
    }).then(r => r.json());
    if (res?.success) {
      note.textContent = `Extracted: ${res.data?.title || res.title || 'Job Posting'}`;
    } else {
      note.textContent = res?.error || 'Could not parse job URL.';
    }
  } catch (e) {
    note.textContent = 'Error sending tab to Karyanande AI.';
  }
});

fetchStatus();
setInterval(fetchStatus, 1500);
