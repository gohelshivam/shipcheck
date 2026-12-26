const stateEl = document.getElementById('state');
const envEl = document.getElementById('env');
const apiEl = document.getElementById('api');
const healthEl = document.getElementById('health');
const refreshBtn = document.getElementById('refresh');

async function checkService() {
  refreshBtn.disabled = true;
  stateEl.textContent = 'Checking...';

  try {
    const [healthRes, apiRes] = await Promise.all([
      fetch('/health'),
      fetch('/api/hello')
    ]);

    const healthData = await healthRes.json();
    const apiData = await apiRes.json();

    healthEl.textContent = JSON.stringify(healthData, null, 2);
    apiEl.textContent = JSON.stringify(apiData, null, 2);
    envEl.textContent = apiData.environment;
    stateEl.textContent = healthData.status === 'ok' ? 'Healthy' : 'Error';
  } catch (error) {
    stateEl.textContent = 'Unavailable';
    apiEl.textContent = error.message;
    healthEl.textContent = error.message;
  } finally {
    refreshBtn.disabled = false;
  }
}

refreshBtn.addEventListener('click', checkService);
checkService();
