
// Simulated data for 12 crates
const CRATE_COUNT = 12;
const crates = {};
const historyLength = 80;
let selected = 'crate01';
const thresholds = { temp: 8, // degrees C for demo
                     ethylene: 0.5, // ppm threshold
                     humidity: 95 };

// Initialize crate state
for(let i=1;i<=CRATE_COUNT;i++){
  const id = 'crate' + String(i).padStart(2,'0');
  crates[id] = {
    id,
    temp: +(3 + Math.random()*3).toFixed(2),
    hum: +(85 + Math.random()*5).toFixed(2),
    eth: +(0.05 + Math.random()*0.1).toFixed(3),
    risk: 0,
    hist: []
  };
  // seed history
  for(let t=0;t<historyLength;t++){
    crates[id].hist.push({
      ts: Date.now() - (historyLength-t)*2000,
      temp: +(3 + Math.random()*3).toFixed(2),
      hum: +(85 + Math.random()*5).toFixed(2),
      eth: +(0.05 + Math.random()*0.1).toFixed(3),
    });
  }
}

// Utility: risk index compute
function computeRisk(c){
  // normalize deviations (simple formula for demo)
  const tempScore = Math.max(0, (c.temp - 2) / 8); // 0..1
  const humScore = Math.max(0, (c.hum - 80) / 20);
  const ethScore = Math.max(0, c.eth / 1.5);
  const risk = Math.min(100, Math.round((0.5*tempScore + 0.2*humScore + 0.3*ethScore)*100));
  return risk;
}

// Create heatmap SVG grid (3 columns x 4 rows)
const svg = document.getElementById('heatmap');
function renderGrid(){
  const cols = 3, rows = 4;
  const w = 380, h = 560;
  const pad = 10;
  const cw = (w - pad*2) / cols;
  const ch = (h - pad*2) / rows;
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svg.innerHTML = '';
  let idx = 0;
  for(let r=0;r<rows;r++){
    for(let c=0;c<cols;c++){
      idx++;
      const id = 'crate' + String(idx).padStart(2,'0');
      const x = pad + c*cw;
      const y = pad + r*ch;
      const rect = document.createElementNS('http://www.w3.org/2000/svg','rect');
      rect.setAttribute('x', x+10);
      rect.setAttribute('y', y+10);
      rect.setAttribute('width', cw-20);
      rect.setAttribute('height', ch-30);
      rect.setAttribute('rx', 8);
      rect.setAttribute('ry', 8);
      rect.setAttribute('id', id);
      rect.classList.add('crate');
      rect.addEventListener('click', ()=> selectCrate(id));
      const label = document.createElementNS('http://www.w3.org/2000/svg','text');
      label.setAttribute('x', x + (cw/2));
      label.setAttribute('y', y + (ch/2));
      label.setAttribute('text-anchor','middle');
      label.setAttribute('dominant-baseline','middle');
      label.setAttribute('font-size','14');
      label.setAttribute('fill','#e6eef6');
      label.textContent = id;
      svg.appendChild(rect);
      svg.appendChild(label);
    }
  }
}
renderGrid();

function colorForRisk(r){
  if(r>70) return '#ff6b6b';
  if(r>40) return '#ffb86b';
  if(r>15) return '#ffd66b';
  return '#6be7b9';
}

// Chart setup
const ctx = document.getElementById('telemetryChart').getContext('2d');
const chart = new Chart(ctx, {
  type: 'line',
  data: {
    labels: Array(historyLength).fill(''),
    datasets: [
      { label: 'Temp (°C)', data: [], fill:false, tension:0.3, borderWidth:2, pointRadius:0 },
      { label: 'Humidity (%)', data: [], fill:false, tension:0.3, borderWidth:2, pointRadius:0 },
      { label: 'Ethylene (ppm)', data: [], fill:false, tension:0.3, borderWidth:2, pointRadius:0 },
    ]
  },
  options: {
    animation:false,
    responsive:true,
    plugins:{legend:{labels:{color:'#dff5fb'}}},
    scales:{
      x:{display:false},
      y:{ticks:{color:'#dff5fb'}, grid:{color:'rgba(255,255,255,0.03)'}}
    }
  }
});

function updateChartFor(id){
  const c = crates[id];
  const labels = c.hist.map(h => new Date(h.ts).toLocaleTimeString());
  chart.data.labels = labels;
  chart.data.datasets[0].data = c.hist.map(h => h.temp);
  chart.data.datasets[1].data = c.hist.map(h => h.hum);
  chart.data.datasets[2].data = c.hist.map(h => h.eth);
  chart.update();
  document.getElementById('selectedTitle').textContent = 'Selected: ' + id;
  document.getElementById('mTemp').textContent = c.temp.toFixed(2);
  document.getElementById('mHum').textContent = c.hum.toFixed(1);
  document.getElementById('mEth').textContent = c.eth.toFixed(3);
  document.getElementById('mRisk').textContent = c.risk + '%';
}

// simulation engine: random walk + occasional spikes
let coolerFailure = false;
function stepSimulation(){
  Object.values(crates).forEach(c => {
    // random walk
    c.temp = +(c.temp + (Math.random()-0.48)*0.25 + (coolerFailure?0.08:0)).toFixed(2);
    c.hum  = +(c.hum  + (Math.random()-0.48)*0.4).toFixed(2);
    c.eth  = +(Math.max(0, c.eth + (Math.random()-0.65)*0.02)).toFixed(3);

    // clamp ranges
    if(c.temp < -2) c.temp = -2;
    if(c.hum < 60) c.hum = 60;
    // compute risk
    c.risk = computeRisk(c);
    // append history
    c.hist.push({ ts: Date.now(), temp: c.temp, hum: c.hum, eth: c.eth });
    if(c.hist.length > historyLength) c.hist.shift();
    // risk alerts
    if(c.risk > 65){
      raiseAlert(`${c.id} HIGH RISK (risk=${c.risk}) — Temp=${c.temp}°C Eth=${c.eth}ppm`);
    } else if(c.eth > thresholds.ethylene && Math.random()<0.27){
      raiseAlert(`${c.id} Ethylene spike (${c.eth} ppm) — consider ventilating or isolating.`);
    }
  });
  // random occasional ethylene spike somewhere
  if(Math.random() < 0.05){
    const keys = Object.keys(crates);
    const pick = keys[Math.floor(Math.random()*keys.length)];
    crates[pick].eth = +(crates[pick].eth + 0.6).toFixed(3);
    raiseAlert(`${pick} manual spike injected (simulation).`);
  }
  // random door event may cool/heat edges - handled by separate control
  renderHeatmap();
  updateChartFor(selected);
}

function renderHeatmap(){
  Object.values(crates).forEach(c => {
    const rect = document.getElementById(c.id);
    const color = colorForRisk(c.risk);
    rect.setAttribute('fill', color);
    rect.setAttribute('stroke', 'rgba(0,0,0,0.25)');
    rect.setAttribute('stroke-width', '1');
  });
}

// UI: select crate
function selectCrate(id){
  selected = id;
  updateChartFor(id);
}

// initial render
Object.values(crates).forEach(c => { c.risk = computeRisk(c); });
renderHeatmap();
updateChartFor(selected);

// simulation timer
const simInterval = setInterval(stepSimulation, 1500);

// alerts
const alertLog = document.getElementById('alertLog');
function raiseAlert(msg){
  const el = document.createElement('div');
  el.className = 'alert-item';
  el.textContent = new Date().toLocaleTimeString() + ' — ' + msg;
  alertLog.prepend(el);
  // simulated SMS (show brief)
  const sms = document.createElement('div');
  sms.className = 'alert-item';
  sms.style.background = 'linear-gradient(90deg, rgba(0,188,212,0.06), rgba(0,0,0,0.02))';
  sms.textContent = 'SMS -> +91-XXXXXXXX: ' + msg;
  alertLog.prepend(sms);
  // keep only 60 items
  while(alertLog.children.length > 60) alertLog.removeChild(alertLog.lastChild);
}

// Controls
document.getElementById('btnDoor').addEventListener('click', ()=>{
  // door open increases temp & humidity on edge crates (crate01..crate03 top row and last row)
  const edges = ['crate01','crate02','crate03','crate10','crate11','crate12'];
  edges.forEach(id => {
    crates[id].temp = +(crates[id].temp + 1.6 + Math.random()*0.8).toFixed(2);
    crates[id].hum  = +(crates[id].hum + 3 + Math.random()*2).toFixed(1);
    crates[id].eth  = +(crates[id].eth + 0.05).toFixed(3);
    crates[id].risk = computeRisk(crates[id]);
  });
  raiseAlert('Door opened: edge crates warmed slightly.');
  renderHeatmap();
});

document.getElementById('btnEthSpike').addEventListener('click', ()=>{
  const keys = Object.keys(crates);
  const pick = keys[Math.floor(Math.random()*keys.length)];
  crates[pick].eth = +(crates[pick].eth + 1.0).toFixed(3);
  crates[pick].risk = computeRisk(crates[pick]);
  raiseAlert(`Manual ethylene spike on ${pick}.`);
  renderHeatmap();
});

document.getElementById('btnCoolFail').addEventListener('click', ()=>{
  coolerFailure = true;
  raiseAlert('Cooler failure simulated: room will warm gradually.');
  setTimeout(()=>{ coolerFailure = false; raiseAlert('Cooler failure simulated: auto-recovery.'); }, 25000);
});

document.getElementById('btnReset').addEventListener('click', ()=>{
  // reset states to safe defaults
  Object.values(crates).forEach(c => {
    c.temp = +(3 + Math.random()*2).toFixed(2);
    c.hum  = +(83 + Math.random()*4).toFixed(2);
    c.eth  = +(0.05 + Math.random()*0.06).toFixed(3);
    c.risk = computeRisk(c);
    c.hist = c.hist.slice(-5);
  });
  alertLog.innerHTML = '';
  raiseAlert('Simulation reset.');
  renderHeatmap();
  updateChartFor(selected);
});

// ROI calculator
document.getElementById('calcRoi').addEventListener('click', ()=>{
  const pallets = Number(document.getElementById('pallets').value);
  const value = Number(document.getElementById('value').value);
  const spoil = Number(document.getElementById('spoil').value)/100;
  const reduction = Number(document.getElementById('reduction').value)/100;
  const sub = Number(document.getElementById('sub').value);
  const monthlyLoss = pallets * value * spoil;
  const avoidedLoss = monthlyLoss * reduction;
  const netMonthlyBenefit = avoidedLoss - sub;
  const pilotCost = 160000; // example pilot cost assumption
  const paybackMonths = netMonthlyBenefit > 0 ? Math.max(0, Math.round(pilotCost / netMonthlyBenefit)) : 'N/A';
  const res = `Monthly loss (baseline): ₹${monthlyLoss.toLocaleString()}
  \nAvoided loss (est): ₹${Math.round(avoidedLoss).toLocaleString()}
  \nSubscription cost / month: ₹${sub.toLocaleString()}
  \nNet monthly benefit: ₹${Math.round(netMonthlyBenefit).toLocaleString()}
  \nEstimated payback: ${paybackMonths} months (pilot cost assumption ₹1,60,000)`;
  document.getElementById('roiResult').textContent = res;
});

// make first render neat
updateChartFor(selected);
renderHeatmap();
