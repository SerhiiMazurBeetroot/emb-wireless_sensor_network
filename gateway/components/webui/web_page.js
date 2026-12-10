const MODES = ["Active", "Light sleep", "Deep sleep"];
/* Node colours by id; ids beyond the list reuse it from the start. */
const NODE_PALETTE = ["#08F7FE", "#FE53BB", "#F5D300", "#00ff9f", "#FF9E3D", "#B388FF"];
const MODE_COLOR = ["#08F7FE", "#F5D300", "#00ff9f"];
const PAD = {L: 48, R: 12, T: 12, B: 22};
let samples = [];
let mode = 2;
let nowS = 0;
let windowSec = 300;
let demoOn = false;
let demoWall = 0;
let demoNext = 0;
let demoSeq = {1: 0, 2: 0};
let linkDown = false;
let gwNow = 0;
let gwWall = 0;
const OFFLINE_AFTER_S = 32;

document.querySelectorAll("button[data-mode]").forEach(function (b) {
  b.addEventListener("click", function () { setMode(Number(b.dataset.mode)); });
});

function setMode(m) {
  if (demoOn) {
    mode = m;
    paintButtons();
    appendLogs(["I (" + Math.round(nowS * 1000) + ") webui: mode " +
      ["active", "light", "deep"][m]]);
    return;
  }
  fetch("/api/mode", {
    method: "POST",
    headers: {"Content-Type": "application/x-www-form-urlencoded"},
    body: "mode=" + m
  }).then(function (r) { return r.json(); }).then(function (j) {
    mode = j.mode;
    paintButtons();
  }).catch(function () {});
}

function nodeColor(id) {
  return NODE_PALETTE[(id - 1 + NODE_PALETTE.length) % NODE_PALETTE.length];
}

/* Node ids present in the samples, ascending. The page draws whatever nodes report. */
function nodeIds() {
  const ids = [];
  samples.forEach(function (s) {
    if (ids.indexOf(s[1]) < 0) ids.push(s[1]);
  });
  return ids.sort(function (a, b) { return a - b; });
}

/* Fill every .node-legend element with one swatch per node. */
function paintLegends(ids) {
  document.querySelectorAll(".node-legend").forEach(function (box) {
    box.textContent = "";
    ids.forEach(function (id) {
      const span = document.createElement("span");
      const sw = document.createElement("i");
      sw.className = "sw line";
      sw.style.background = nodeColor(id);
      sw.style.boxShadow = "0 0 6px " + nodeColor(id);
      span.appendChild(sw);
      span.appendChild(document.createTextNode("Node " + id));
      box.appendChild(span);
    });
  });
}

function modeWait() {
  const pending = [];
  nodeIds().forEach(function (id) {
    const s = lastOf(id);
    if (s && s[2] !== mode) pending.push(s[2]);
  });
  if (!pending.length) return "";
  const same = pending.every(function (m) { return m === pending[0]; });
  if (same) return " · still " + MODES[pending[0]] + " until the next packet";
  return " · waiting for the next packet";
}

function paintButtons() {
  document.querySelectorAll("button[data-mode]").forEach(function (b) {
    b.classList.toggle("on", Number(b.dataset.mode) === mode);
  });
  let text = (demoOn ? "Demo · " : "") + "Commanded mode: " + (MODES[mode] || "");
  text += modeWait();
  if (linkDown && !demoOn) text += " · no link";
  document.getElementById("status").textContent = text;
}

const FLAG_BITS = [
  [0x02, "sensor error", true],
  [0x04, "low battery", true],
  [0x10, "radio error", true],
  [0x08, "missed packet", false],
  [0x01, "boot", false]
];

function addStat(dl, label, value) {
  const wrap = document.createElement("div");
  const dt = document.createElement("dt");
  const dd = document.createElement("dd");
  dt.textContent = label;
  dd.textContent = value;
  wrap.appendChild(dt);
  wrap.appendChild(dd);
  dl.appendChild(wrap);
  return dd;
}

function ageText(s, now) {
  if (typeof now !== "number") return "";
  const d = Math.max(0, Math.round(now - s[0]));
  if (d >= OFFLINE_AFTER_S) {
    if (d < 60) return "off " + d + " s";
    const m = Math.floor(d / 60);
    const r = d % 60;
    return r ? "off " + m + " min " + r + " s" : "off " + m + " min";
  }
  if (d < 5) return "just now";
  if (d < 60) return d + " s ago";
  const m = Math.floor(d / 60);
  const r = d % 60;
  return r ? m + " min " + r + " s ago" : m + " min ago";
}

function nodeCard(s, now) {
  const id = s[1];
  const flags = s[9] || 0;
  const offline = typeof now === "number" && Math.round(now - s[0]) >= OFFLINE_AFTER_S;
  const art = document.createElement("article");
  art.className = "card node" + (offline ? " offline" : "");
  art.style.setProperty("--node", nodeColor(id));

  const top = document.createElement("div");
  top.className = "node-top";
  const title = document.createElement("h2");
  title.textContent = "Node " + id;
  const meta = document.createElement("div");
  meta.className = "node-meta";
  const age = ageText(s, now);
  if (age) {
    const stamp = document.createElement("span");
    stamp.className = offline ? "age off" : "age";
    stamp.textContent = age;
    meta.appendChild(stamp);
  }
  const pill = document.createElement("span");
  pill.className = "pill m" + s[2];
  pill.title = "Mode of this sample";
  pill.textContent = MODES[s[2]] || ("mode " + s[2]);
  meta.appendChild(pill);
  top.appendChild(title);
  top.appendChild(meta);

  const dl = document.createElement("dl");
  dl.className = "stats";
  addStat(dl, "Temp", (s[3] / 100).toFixed(2) + " °C");
  addStat(dl, "Humidity", (s[4] / 100).toFixed(1) + " %");
  addStat(dl, "Pressure", s[5] ? s[5] + " hPa" : "—");
  const bat = addStat(dl, "Battery", (s[6] / 1000).toFixed(3) + " V");
  const cur = addStat(dl, "Current", (s[7] / 1000).toFixed(2) + " mA");
  const bus = addStat(dl, "Bus", (s[8] / 1000).toFixed(3) + " V");
  if (flags & 0x04) bat.classList.add("warn");
  if (s[7] === 0 && s[8] === 0) {
    cur.classList.add("quiet");
    bus.classList.add("quiet");
  }

  const badges = document.createElement("div");
  badges.className = "flags";
  FLAG_BITS.forEach(function (bit) {
    if (!(flags & bit[0])) return;
    const tag = document.createElement("span");
    tag.className = bit[2] ? "flag bad" : "flag";
    tag.textContent = bit[1];
    badges.appendChild(tag);
  });
  if (s[7] === 0 && s[8] === 0) {
    const tag = document.createElement("span");
    tag.className = "flag";
    tag.textContent = "INA219 silent";
    badges.appendChild(tag);
  }

  art.appendChild(top);
  art.appendChild(dl);
  if (badges.childNodes.length) art.appendChild(badges);
  return art;
}

function paintNodes(now) {
  const box = document.getElementById("nodes");
  const ids = nodeIds();
  box.textContent = "";
  if (!ids.length) {
    const p = document.createElement("p");
    p.className = "note";
    p.textContent = "Waiting for samples";
    box.appendChild(p);
    return;
  }
  ids.forEach(function (id) {
    box.appendChild(nodeCard(lastOf(id), now));
  });
}

function lastOf(node) {
  for (let i = samples.length - 1; i >= 0; i--) {
    if (samples[i][1] === node) return samples[i];
  }
  return null;
}

function demoPoint(t, node, m) {
  const w = Math.sin(t / 35);
  if (node === 1) {
    return [t, 1, m, Math.round(2210 + w * 35), Math.round(4820 + w * 70), 1012,
      3860, Math.round(7200 + w * 900), 3304, 0];
  }
  return [t, 2, m, Math.round(2234 + w * 25), Math.round(6380 + w * 50), 0,
    3932, Math.round(6400 + w * 600), 3312, 0];
}

function buildDemo(end) {
  const out = [];
  for (let t = end - 480; t <= end; t += 10) {
    const age = end - t;
    const m = age > 200 ? 2 : age > 100 ? 1 : mode;
    out.push(demoPoint(t, 1, m));
    out.push(demoPoint(t, 2, m));
  }
  return out;
}

function demoLogLines(s) {
  const tAbs = Math.abs(s[3]);
  const temp = (s[3] < 0 ? "-" : "") + Math.floor(tAbs / 100) + "." +
    String(tAbs % 100).padStart(2, "0");
  const hum = Math.floor(s[4] / 100) + "." + String(s[4] % 100).padStart(2, "0");
  const flags = "0x" + (s[9] || 0).toString(16).padStart(2, "0").toUpperCase();
  const ms = Math.round(s[0] * 1000);
  demoSeq[s[1]] = (demoSeq[s[1]] || 0) + 1;
  const seq = demoSeq[s[1]];
  return [
    "I (" + ms + ") gateway: DATA node=" + s[1] + " seq=" + seq +
      " temp=" + temp + "C hum=" + hum + "% press=" + s[5] + "hPa bat=" + s[6] +
      "mV current=" + s[7] + "uA vbus=" + s[8] + "mV mode=" + s[2] +
      " flags=" + flags + " attempt=0",
    "I (" + (ms + 2) + ") gateway: ACK seq=" + seq + " node=" + s[1] + " attempt=0"
  ];
}

function resetDemoLog(rows) {
  document.getElementById("term").textContent = "";
  demoSeq = {1: 0, 2: 0};
  const lines = [];
  rows.forEach(function (s) {
    demoLogLines(s).forEach(function (line) { lines.push(line); });
  });
  appendLogs(lines);
}

function stepDemo() {
  const wall = Date.now();
  const dt = (wall - demoWall) / 1000;
  demoWall = wall;
  if (dt > 0) nowS += dt;
  const fresh = [];
  while (demoNext <= nowS + 0.001) {
    fresh.push(demoPoint(demoNext, 1, mode));
    fresh.push(demoPoint(demoNext, 2, mode));
    demoNext += 10;
  }
  fresh.forEach(function (s) { samples.push(s); });
  if (fresh.length) appendLogs(fresh.reduce(function (lines, s) {
    return lines.concat(demoLogLines(s));
  }, []));
  const keep = nowS - 7200;
  samples = samples.filter(function (s) { return s[0] >= keep; });
  paintButtons();
  paintNodes(nowS);
  drawAll();
}

function setDemo(on) {
  demoOn = on;
  document.getElementById("demo").classList.toggle("on", on);
  if (on) {
    if (!nowS) nowS = 600;
    nowS = Math.floor(nowS);
    samples = buildDemo(nowS);
    demoNext = nowS + 10;
    demoWall = Date.now();
    resetDemoLog(samples);
    paintButtons();
    paintNodes(nowS);
    drawAll();
    return;
  }
  demoWall = 0;
  demoSeq = {1: 0, 2: 0};
  samples = [];
  document.getElementById("term").textContent = "";
  logReady = false;
  logAfter = 0;
  paintNodes(nowS);
  drawAll();
  load();
}

document.getElementById("demo").addEventListener("click", function () {
  setDemo(!demoOn);
});

function load() {
  if (demoOn) {
    stepDemo();
    return;
  }
  fetch("/api/samples").then(function (r) {
    if (!r.ok) throw new Error("http");
    return r.json();
  }).then(function (j) {
    if (demoOn) return;
    linkDown = false;
    mode = j.mode;
    samples = j.samples || [];
    if (typeof j.now === "number") {
      nowS = j.now;
      gwNow = j.now;
      gwWall = Date.now();
    }
    paintButtons();
    paintNodes(nowS);
    drawAll();
  }).catch(function () {
    if (demoOn) return;
    linkDown = true;
    if (gwWall) nowS = gwNow + (Date.now() - gwWall) / 1000;
    paintButtons();
    paintNodes(nowS);
    drawAll();
  });
}

function series(node, idx, scale, keep) {
  const out = [];
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    if (s[1] !== node) continue;
    if (windowSec && s[0] < (nowS || s[0]) - windowSec) continue;
    if (keep && !keep(s)) continue;
    out.push({t: s[0], y: s[idx] / scale, mode: s[2]});
  }
  return out;
}

function inaLive(s) {
  return s[7] !== 0 || s[8] !== 0;
}

function selectedCharts() {
  const on = [];
  document.querySelectorAll("#chart-picks button.on").forEach(function (b) {
    on.push(b.dataset.chart);
  });
  return on;
}

function applyCharts() {
  const on = selectedCharts();
  document.querySelectorAll(".grid > section").forEach(function (sec) {
    const show = on.indexOf(sec.dataset.chart) >= 0;
    sec.classList.toggle("off", !show);
    sec.classList.toggle("wide", on.length === 1 && show);
  });
  document.querySelectorAll("#span-picks button").forEach(function (b) {
    b.classList.toggle("on", Number(b.dataset.span) === windowSec);
  });
  try {
    sessionStorage.setItem("wsn-charts", on.join(","));
    sessionStorage.setItem("wsn-span", String(windowSec));
  } catch (e) {}
  requestAnimationFrame(drawAll);
}

function restoreView() {
  let charts = "";
  let span = "";
  try {
    charts = sessionStorage.getItem("wsn-charts") || "";
    span = sessionStorage.getItem("wsn-span") || "";
  } catch (e) {}
  if (charts) {
    const on = charts.split(",");
    document.querySelectorAll("#chart-picks button").forEach(function (b) {
      b.classList.toggle("on", on.indexOf(b.dataset.chart) >= 0);
    });
  }
  if (span !== "" && !isNaN(Number(span))) windowSec = Number(span);
}

document.querySelectorAll("#chart-picks button").forEach(function (b) {
  b.addEventListener("click", function () {
    const on = selectedCharts();
    if (b.classList.contains("on") && on.length === 1) return;
    b.classList.toggle("on");
    applyCharts();
  });
});

document.querySelectorAll("#span-picks button").forEach(function (b) {
  b.addEventListener("click", function () {
    windowSec = Number(b.dataset.span);
    applyCharts();
  });
});

function drawAll() {
  const ids = nodeIds();
  const each = function (idx, scale, keep) {
    return ids.map(function (id) { return series(id, idx, scale, keep); });
  };
  paintLegends(ids);
  drawIV(document.getElementById("iv"), ids);
  drawLine(document.getElementById("temp"), ids, each(3, 100));
  drawLine(document.getElementById("press"), ids, each(5, 1, function (s) { return s[5] !== 0; }));
  drawLine(document.getElementById("hum"), ids, each(4, 100));
}

/* Area fill and line for each node's list, in node-id order. */
function strokeAll(g, ids, lists, map, h, fill, dashed) {
  lists.forEach(function (list, i) {
    if (fill) fillUnder(g, list, map, nodeColor(ids[i]), h);
  });
  lists.forEach(function (list, i) {
    stroke(g, list, map, nodeColor(ids[i]), dashed);
  });
}

function setup(canvas) {
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth || 300;
  const h = canvas.clientHeight || 220;
  canvas.width = Math.floor(w * dpr);
  canvas.height = Math.floor(h * dpr);
  const g = canvas.getContext("2d");
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = "#212946";
  g.fillRect(0, 0, w, h);
  return {g: g, w: w, h: h};
}

function bounds(lists) {
  let t0 = Infinity, t1 = -Infinity, y0 = Infinity, y1 = -Infinity, n = 0;
  lists.forEach(function (list) {
    list.forEach(function (p) {
      n++;
      if (p.t < t0) t0 = p.t;
      if (p.t > t1) t1 = p.t;
      if (p.y < y0) y0 = p.y;
      if (p.y > y1) y1 = p.y;
    });
  });
  if (!n) return null;
  if (nowS > t1) t1 = nowS;
  if (t0 === t1) { t0 -= 1; t1 += 1; }
  if (y0 === y1) { y0 -= 1; y1 += 1; }
  const pad = (y1 - y0) * 0.12;
  return {t0: t0, t1: t1, y0: y0 - pad, y1: y1 + pad};
}

function agoLabel(t) {
  const now = nowS > 0 ? nowS : t;
  const d = Math.max(0, Math.round(now - t));
  if (d < 5) return "now";
  if (d < 60) return d + " s ago";
  const m = Math.round(d / 60);
  if (m < 60) return m + " min ago";
  const h = Math.floor(d / 3600);
  const rm = Math.round((d - h * 3600) / 60);
  if (!rm) return h + " h ago";
  return h + " h " + rm + " m ago";
}

function axes(g, w, h, b, rightPad) {
  const L = PAD.L, R = rightPad == null ? PAD.R : rightPad, T = PAD.T, B = PAD.B;
  g.strokeStyle = "#2A3459";
  g.fillStyle = "#c5cce4";
  g.font = "11px ui-monospace, Menlo, Consolas, monospace";
  g.beginPath();
  for (let i = 0; i <= 4; i++) {
    const y = T + (h - T - B) * i / 4;
    g.moveTo(L, y);
    g.lineTo(w - R, y);
    const val = b.y1 - (b.y1 - b.y0) * i / 4;
    g.fillText(val.toFixed(1), 2, y + 4);
  }
  g.stroke();
  g.fillText(agoLabel(b.t0), L, h - 6);
  const end = agoLabel(b.t1);
  g.fillText(end, w - R - g.measureText(end).width, h - 6);
  return {
    x: function (t) { return L + (w - L - R) * (t - b.t0) / (b.t1 - b.t0); },
    y: function (v) { return T + (h - T - B) * (b.y1 - v) / (b.y1 - b.y0); }
  };
}

function trace(g, pts, map) {
  g.beginPath();
  pts.forEach(function (p, i) {
    const x = map.x(p.t);
    const y = map.y(p.y);
    if (i === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  });
}

function fillUnder(g, pts, map, color, h) {
  if (pts.length < 2) return;
  const top = map.y(pts[0].y);
  const grad = g.createLinearGradient(0, Math.min(top, PAD.T), 0, h - PAD.B);
  grad.addColorStop(0, color);
  grad.addColorStop(1, "rgba(33, 41, 70, 0)");
  g.save();
  g.globalAlpha = 0.28;
  g.beginPath();
  pts.forEach(function (p, i) {
    const x = map.x(p.t);
    const y = map.y(p.y);
    if (i === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  });
  g.lineTo(map.x(pts[pts.length - 1].t), h - PAD.B);
  g.lineTo(map.x(pts[0].t), h - PAD.B);
  g.closePath();
  g.fillStyle = grad;
  g.fill();
  g.restore();
}

function stroke(g, pts, map, color, dashed) {
  if (!pts.length) return;
  g.save();
  g.lineJoin = "round";
  g.lineCap = "round";
  g.strokeStyle = color;
  g.setLineDash(dashed ? [5, 4] : []);
  [7, 4, 2].forEach(function (w, i) {
    g.globalAlpha = 0.08 + i * 0.07;
    g.lineWidth = w;
    trace(g, pts, map);
    g.stroke();
  });
  g.globalAlpha = 1;
  g.lineWidth = 1.5;
  trace(g, pts, map);
  g.stroke();
  g.restore();
}

function dots(g, pts, map) {
  pts.forEach(function (p) {
    const color = MODE_COLOR[p.mode] || "#ffffff";
    const x = map.x(p.t);
    const y = map.y(p.y);
    g.beginPath();
    g.fillStyle = color;
    g.globalAlpha = 0.35;
    g.arc(x, y, 7, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = 1;
    g.beginPath();
    g.arc(x, y, 2.4, 0, Math.PI * 2);
    g.fill();
  });
}

function drawLine(canvas, ids, lists) {
  const view = setup(canvas);
  const b = bounds(lists);
  if (!b) {
    view.g.fillStyle = "#08F7FE";
    view.g.font = "12px ui-monospace, Menlo, Consolas, monospace";
    view.g.fillText("No data yet", 16, 28);
    return;
  }
  const map = axes(view.g, view.w, view.h, b);
  strokeAll(view.g, ids, lists, map, view.h, true, false);
}

function voltageSpan(lists) {
  const b = bounds(lists);
  if (!b) return null;
  const span = Math.max(b.y1 - b.y0, 0.6);
  const mid = (b.y0 + b.y1) / 2;
  return {y0: mid - span / 2, y1: mid + span / 2};
}

function voltageLabels(g, w, h, span) {
  g.fillStyle = "#9aa4c7";
  g.font = "11px ui-monospace, Menlo, Consolas, monospace";
  for (let i = 0; i <= 4; i++) {
    const y = PAD.T + (h - PAD.T - PAD.B) * i / 4;
    const val = span.y1 - (span.y1 - span.y0) * i / 4;
    const label = val.toFixed(2);
    g.fillText(label, w - g.measureText(label).width - 2, y + 4);
  }
}

function drawIV(canvas, ids) {
  const view = setup(canvas);
  const currents = ids.map(function (id) { return series(id, 7, 1000, inaLive); });
  const volts = ids.map(function (id) { return series(id, 8, 1000, inaLive); });
  const b = bounds(currents);
  if (!b) {
    view.g.fillStyle = "#08F7FE";
    view.g.font = "12px ui-monospace, Menlo, Consolas, monospace";
    view.g.fillText("No data yet", 16, 28);
    return;
  }
  const map = axes(view.g, view.w, view.h, b, 46);
  strokeAll(view.g, ids, currents, map, view.h, true, false);
  currents.forEach(function (list) { dots(view.g, list, map); });
  const span = voltageSpan(volts);
  if (!span) return;
  const vmap = {
    x: map.x,
    y: function (v) {
      return PAD.T + (view.h - PAD.T - PAD.B) * (span.y1 - v) / (span.y1 - span.y0);
    }
  };
  strokeAll(view.g, ids, volts, vmap, view.h, false, true);
  voltageLabels(view.g, view.w, view.h, span);
}

let logAfter = 0;
let logReady = false;

function logClass(text) {
  if (text.charAt(0) === "E") return "e";
  if (text.charAt(0) === "W") return "w";
  if (text.charAt(0) === "I") return "i";
  return "";
}

function appendLogs(lines) {
  const box = document.getElementById("term");
  if (!lines || !lines.length) return;
  const stick = box.scrollHeight - box.scrollTop - box.clientHeight < 28;
  lines.forEach(function (text) {
    const row = document.createElement("div");
    const kind = logClass(text);
    if (kind) row.className = kind;
    row.textContent = text;
    box.appendChild(row);
  });
  while (box.childNodes.length > 200) {
    box.removeChild(box.firstChild);
  }
  if (stick) box.scrollTop = box.scrollHeight;
}

function pollLogs() {
  if (demoOn) return;
  const url = logReady ? "/api/logs?after=" + logAfter : "/api/logs";
  fetch(url).then(function (r) { return r.json(); }).then(function (j) {
    if (demoOn) return;
    logReady = true;
    if (typeof j.next === "number") logAfter = j.next;
    appendLogs(j.lines);
  }).catch(function () {});
}

document.getElementById("log-clear").addEventListener("click", function () {
  document.getElementById("term").textContent = "";
});

function toCsv(rows) {
  const names = ["active", "light", "deep"];
  let out = "time_s,node,mode,temp_c,humidity_pct,pressure_hpa,battery_mv,current_ua,voltage_mv,flags\r\n";
  rows.forEach(function (s) {
    const tAbs = Math.abs(s[3]);
    const temp = (s[3] < 0 ? "-" : "") + Math.floor(tAbs / 100) + "." +
      String(tAbs % 100).padStart(2, "0");
    const hum = Math.floor(s[4] / 100) + "." + String(s[4] % 100).padStart(2, "0");
    const flags = "0x" + (s[9] || 0).toString(16).padStart(2, "0").toUpperCase();
    out += [Math.round(s[0]), s[1], names[s[2]] || s[2], temp, hum, s[5], s[6], s[7], s[8], flags].join(",") + "\r\n";
  });
  return out;
}

document.getElementById("export").addEventListener("click", function (ev) {
  if (!demoOn) return;
  ev.preventDefault();
  const rows = samples.filter(function (s) {
    return !windowSec || s[0] >= nowS - windowSec;
  });
  const blob = new Blob([toCsv(rows)], {type: "text/csv"});
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "wsn-demo.csv";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(a.href);
});

document.querySelectorAll("#tabs button").forEach(function (b) {
  b.addEventListener("click", function () { showPane(b.dataset.pane); });
});

function showPane(name) {
  document.body.classList.toggle("pane-log", name === "log");
  document.body.classList.toggle("pane-charts", name !== "log");
  document.querySelectorAll("#tabs button").forEach(function (b) {
    b.classList.toggle("on", b.dataset.pane === name);
  });
  paintTermButton();
  if (name === "log") {
    requestAnimationFrame(function () {
      const box = document.getElementById("term");
      box.scrollTop = box.scrollHeight;
    });
  } else {
    requestAnimationFrame(drawAll);
  }
}

function narrowLayout() {
  return window.matchMedia("(max-width: 900px)").matches;
}

function termShown() {
  if (narrowLayout()) return document.body.classList.contains("pane-log");
  return !document.body.classList.contains("term-off");
}

function paintTermButton() {
  document.getElementById("term-toggle").classList.toggle("on", termShown());
}

function toggleTerm() {
  if (narrowLayout()) {
    showPane(document.body.classList.contains("pane-log") ? "charts" : "log");
    return;
  }
  const hide = !document.body.classList.contains("term-off");
  document.body.classList.toggle("term-off", hide);
  try { sessionStorage.setItem("wsn-term", hide ? "0" : "1"); } catch (e) {}
  paintTermButton();
  requestAnimationFrame(function () {
    drawAll();
    if (!hide) {
      const box = document.getElementById("term");
      box.scrollTop = box.scrollHeight;
    }
  });
}

document.getElementById("term-toggle").addEventListener("click", toggleTerm);

try {
  if (sessionStorage.getItem("wsn-term") === "0") document.body.classList.add("term-off");
} catch (e) {}
paintTermButton();

restoreView();
applyCharts();
paintButtons();
load();
pollLogs();
setInterval(load, 2000);
setInterval(pollLogs, 1000);
window.addEventListener("resize", function () {
  paintTermButton();
  drawAll();
});
