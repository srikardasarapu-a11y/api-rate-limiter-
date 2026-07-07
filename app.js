/**
 * LimiterX - Application Orchestrator and UI Controller
 * Manages simulation state, visualizer loops, interactive console, and charts.
 */

document.addEventListener('DOMContentLoaded', () => {
  
  // --- DOM Elements ---
  const algoTabs = document.getElementById('algoTabs');
  const configForm = document.getElementById('configForm');
  const inpCapacity = document.getElementById('inp-capacity');
  const valCapacity = document.getElementById('val-capacity');
  const inpRate = document.getElementById('inp-rate');
  const valRate = document.getElementById('val-rate');
  const rateLabelText = document.getElementById('rate-label-text');
  const ctrlWindow = document.getElementById('ctrl-window');
  const inpWindow = document.getElementById('inp-window');
  const valWindow = document.getElementById('val-window');
  const inpCost = document.getElementById('inp-cost');
  const valCost = document.getElementById('val-cost');
  
  const clientProfile = document.getElementById('clientProfile');
  const clientIdInput = document.getElementById('clientIdInput');
  const btnSendRequest = document.getElementById('btnSendRequest');
  const btnStormRequest = document.getElementById('btnStormRequest');
  const stormControlGroup = document.getElementById('stormControlGroup');
  const inpStormRate = document.getElementById('inp-storm-rate');
  const valStormRate = document.getElementById('val-storm-rate');
  const btnClearState = document.getElementById('btnClearState');
  
  // Visualizers
  const visualizerViewport = document.getElementById('visualizerViewport');
  const droplet = document.getElementById('droplet');
  
  // Token Bucket
  const vizTokenBucket = document.getElementById('viz-TokenBucket');
  const tokenBucketFrame = document.getElementById('tokenbucket-frame');
  const tokenBucketCount = document.getElementById('tokenbucket-count');
  const tokenBucketCap = document.getElementById('tokenbucket-cap');
  
  // Leaky Bucket
  const vizLeakyBucket = document.getElementById('viz-LeakyBucket');
  const leakyBucketFrame = document.getElementById('leakybucket-frame');
  const leakyBucketWater = document.getElementById('leakybucket-water');
  const leakyBucketCount = document.getElementById('leakybucket-count');
  const leakyBucketCap = document.getElementById('leakybucket-cap');
  
  // Fixed Window
  const vizFixedWindow = document.getElementById('viz-FixedWindow');
  const fixedWindowGrid = document.getElementById('fixedWindowGrid');
  const fixedWindowTimerBar = document.getElementById('fixedWindowTimerBar');
  const fixedWindowTimerVal = document.getElementById('fixedWindowTimerVal');
  
  // Sliding Window Log
  const vizSlidingWindowLog = document.getElementById('viz-SlidingWindowLog');
  const slidingLogNodes = document.getElementById('slidingLogNodes');
  const slidingLogWindowRange = document.getElementById('slidingLogWindowRange');
  
  // Sliding Window Counter
  const vizSlidingWindowCounter = document.getElementById('viz-SlidingWindowCounter');
  const slideCountPrev = document.getElementById('slideCountPrev');
  const slideWeightPrev = document.getElementById('slideWeightPrev');
  const slideCountCurr = document.getElementById('slideCountCurr');
  const slideWeightCurr = document.getElementById('slideWeightCurr');
  const slideMathSum = document.getElementById('slideMathSum');
  
  // Stats
  const statAllowed = document.getElementById('statAllowed');
  const statBlocked = document.getElementById('statBlocked');
  const statTotal = document.getElementById('statTotal');
  const statBlockRate = document.getElementById('statBlockRate');
  
  // Console logs
  const consoleLogs = document.getElementById('consoleLogs');
  const btnClearLogs = document.getElementById('btnClearLogs');
  
  // Code & Educational
  const codeTabs = document.getElementById('codeTabs');
  const codeViewer = document.getElementById('codeViewer');
  const btnCopyCode = document.getElementById('btnCopyCode');
  
  const infoHowItWorks = document.getElementById('infoHowItWorks');
  const infoPros = document.getElementById('infoPros');
  const infoCons = document.getElementById('infoCons');

  // --- Simulation State ---
  let activeAlgoName = 'TokenBucket';
  let limiters = {};
  let stormInterval = null;
  let stormActive = false;
  let simulatedTimeOffset = 0; // Allows speed-ups or ticks
  
  // Metrics tracking
  let metrics = {
    allowed: 0,
    blocked: 0,
    total: 0
  };

  // Sparkline history (20 bins of 1 second each)
  const chartBinCount = 20;
  let chartDataAllowed = new Array(chartBinCount).fill(0);
  let chartDataBlocked = new Array(chartBinCount).fill(0);
  let lastChartBinTime = Date.now();

  // Drip sound / visuals control for Leaky Bucket
  let lastDripTime = Date.now();

  // --- Initialize Rate Limiters ---
  function getLimiterConfig() {
    const capacity = parseInt(inpCapacity.value);
    const rate = parseFloat(inpRate.value);
    const windowSize = parseInt(inpWindow.value);
    return {
      capacity: capacity,
      refillRate: rate,
      leakRate: rate,
      limit: capacity,
      windowSize: windowSize
    };
  }

  function reinitializeLimiters() {
    const config = getLimiterConfig();
    limiters = {
      TokenBucket: new window.Algorithms.TokenBucket(config),
      LeakyBucket: new window.Algorithms.LeakyBucket(config),
      FixedWindow: new window.Algorithms.FixedWindow(config),
      SlidingWindowLog: new window.Algorithms.SlidingWindowLog(config),
      SlidingWindowCounter: new window.Algorithms.SlidingWindowCounter(config)
    };
    
    // Reset DOM counts
    tokenBucketCap.textContent = config.capacity;
    leakyBucketCap.textContent = config.capacity;
    
    updateActiveView();
  }

  // --- Client Profile Customizers ---
  const profiles = {
    standard: { idPrefix: 'usr_std_', cost: 1, stormRate: 2 },
    premium: { idPrefix: 'usr_vip_', cost: 1, stormRate: 8 },
    bot: { idPrefix: 'bot_spam_', cost: 1, stormRate: 12 },
    custom: { idPrefix: 'usr_custom_', cost: 2, stormRate: 5 }
  };

  function applyClientProfile() {
    const selected = clientProfile.value;
    const prof = profiles[selected];
    
    // Generate random client ID
    const randomHex = Math.floor(Math.random() * 16777215).toString(16).substring(0, 6);
    clientIdInput.value = prof.idPrefix + randomHex;
    
    // Set typical cost
    inpCost.value = prof.cost;
    valCost.textContent = prof.cost;
    
    // Set storm rate slider
    inpStormRate.value = prof.stormRate;
    valStormRate.textContent = prof.stormRate + ' /s';
    
    if (stormActive) {
      stopStorm();
      startStorm();
    }
  }

  // --- View Switcher ---
  function updateActiveView() {
    // Hide all
    vizTokenBucket.style.display = 'none';
    vizLeakyBucket.style.display = 'none';
    vizFixedWindow.style.display = 'none';
    vizSlidingWindowLog.style.display = 'none';
    vizSlidingWindowCounter.style.display = 'none';

    // Show selected
    document.getElementById(`viz-${activeAlgoName}`).style.display = 'block';

    // Update rules label/visibility
    if (activeAlgoName === 'TokenBucket') {
      ctrlWindow.style.display = 'none';
      document.getElementById('ctrl-rate').style.display = 'block';
      rateLabelText.textContent = 'Refill Rate (tokens/sec)';
      document.getElementById('ctrl-capacity').style.display = 'block';
      document.querySelector('#ctrl-capacity label span').textContent = 'Bucket Capacity';
    } else if (activeAlgoName === 'LeakyBucket') {
      ctrlWindow.style.display = 'none';
      document.getElementById('ctrl-rate').style.display = 'block';
      rateLabelText.textContent = 'Leak Rate (requests/sec)';
      document.getElementById('ctrl-capacity').style.display = 'block';
      document.querySelector('#ctrl-capacity label span').textContent = 'Queue Capacity (Water Limit)';
    } else {
      // Window based algorithms
      ctrlWindow.style.display = 'block';
      document.getElementById('ctrl-rate').style.display = 'none';
      document.getElementById('ctrl-capacity').style.display = 'block';
      document.querySelector('#ctrl-capacity label span').textContent = 'Window Max Request Limit';
    }

    // Adjust specific inputs
    const config = getLimiterConfig();
    limiters[activeAlgoName].updateConfig(config);

    // Update explanations
    updateEducationalInfo();
    updateCodeDisplay();
  }

  // --- Dynamic Form Value sync ---
  function syncFormValues() {
    valCapacity.textContent = inpCapacity.value;
    
    if (activeAlgoName === 'TokenBucket' || activeAlgoName === 'LeakyBucket') {
      valRate.textContent = inpRate.value + '/s';
    }
    
    valWindow.textContent = inpWindow.value + ' ms';
    valCost.textContent = inpCost.value;
    valStormRate.textContent = inpStormRate.value + ' /s';

    // Sync limiter instances
    const config = getLimiterConfig();
    if (limiters[activeAlgoName]) {
      limiters[activeAlgoName].updateConfig(config);
    }
  }

  // --- Sandbox Actions ---
  function sendMockRequest() {
    const clientId = clientIdInput.value.trim();
    const cost = parseInt(inpCost.value);
    const now = Date.now() + simulatedTimeOffset;
    
    const limiter = limiters[activeAlgoName];
    const result = limiter.tryConsume(clientId, cost, now);
    
    // Update dashboard metrics
    metrics.total++;
    if (result.allowed) {
      metrics.allowed++;
      chartDataAllowed[chartBinCount - 1] += cost;
      triggerFlashEffect(true);
    } else {
      metrics.blocked++;
      chartDataBlocked[chartBinCount - 1] += cost;
      triggerFlashEffect(false);
    }
    updateStatsDOM();
    
    // Log details to System Console
    logRequestToConsole(clientId, cost, result, now);
  }

  function triggerFlashEffect(allowed) {
    let frameToFlash;
    if (activeAlgoName === 'TokenBucket') frameToFlash = tokenBucketFrame;
    else if (activeAlgoName === 'LeakyBucket') frameToFlash = leakyBucketFrame;
    else if (activeAlgoName === 'FixedWindow') {
      // Flash grid cells
      frameToFlash = fixedWindowGrid;
    } else if (activeAlgoName === 'SlidingWindowLog') {
      frameToFlash = slidingLogWindowRange;
    } else if (activeAlgoName === 'SlidingWindowCounter') {
      frameToFlash = document.querySelector('.window-block.curr');
    }

    if (frameToFlash) {
      const className = allowed ? 'success-flash' : 'reject-flash';
      frameToFlash.classList.add(className);
      setTimeout(() => {
        frameToFlash.classList.remove(className);
      }, 300);
    }
  }

  // Format response headers and content for logger console
  function logRequestToConsole(clientId, cost, result, timestamp) {
    const dateStr = new Date(timestamp).toLocaleTimeString();
    const logItem = document.createElement('div');
    logItem.className = `log-entry ${result.allowed ? 'allowed' : 'blocked'}`;

    const headersId = 'headers_' + Math.random().toString(36).substring(2, 9);
    
    let statusText = result.allowed ? '200 OK' : '429 Too Many Requests';
    
    // Prepare Headers block string
    let headersStr = '';
    if (result.allowed) {
      headersStr = `HTTP/1.1 200 OK\n`;
      headersStr += `Content-Type: application/json\n`;
      headersStr += `X-RateLimit-Limit: ${result.limit}\n`;
      headersStr += `X-RateLimit-Remaining: ${result.remaining}\n`;
      headersStr += `X-RateLimit-Reset: ${result.resetSeconds}s`;
    } else {
      headersStr = `HTTP/1.1 429 Too Many Requests\n`;
      headersStr += `Content-Type: application/json\n`;
      headersStr += `Retry-After: ${result.retryAfterSeconds}s\n`;
      headersStr += `X-RateLimit-Limit: ${result.limit}\n`;
      headersStr += `X-RateLimit-Remaining: 0\n`;
      headersStr += `X-RateLimit-Reset: ${result.resetSeconds}s`;
    }

    logItem.innerHTML = `
      <div class="log-meta">
        <span>[IP: ${clientId}] &middot; Cost: ${cost}</span>
        <span>${dateStr}</span>
      </div>
      <div class="log-content">
        <strong>${result.allowed ? 'GET' : 'BLOCKED'}</strong> /api/v1/data &rarr; <span style="color: ${result.allowed ? 'var(--status-success)' : 'var(--status-error)'}">${statusText}</span>
      </div>
      <div class="log-headers-toggle" onclick="document.getElementById('${headersId}').classList.toggle('show')">
        Toggle HTTP Response Headers
      </div>
      <pre class="log-headers-details" id="${headersId}">${headersStr}</pre>
    `;

    consoleLogs.appendChild(logItem);
    consoleLogs.scrollTop = consoleLogs.scrollHeight;

    // Prune logs if they grow too large
    if (consoleLogs.children.length > 50) {
      consoleLogs.removeChild(consoleLogs.firstChild);
    }
  }

  function updateStatsDOM() {
    statAllowed.textContent = metrics.allowed;
    statBlocked.textContent = metrics.blocked;
    statTotal.textContent = metrics.total;
    const rate = metrics.total > 0 ? Math.round((metrics.blocked / metrics.total) * 100) : 0;
    statBlockRate.textContent = rate + '%';
  }

  function clearAllState() {
    metrics = { allowed: 0, blocked: 0, total: 0 };
    updateStatsDOM();
    reinitializeLimiters();
    
    // Clear console
    consoleLogs.innerHTML = `
      <div class="log-entry" style="border-left-color: var(--accent-cyan)">
        <div class="log-meta">
          <span>[SYSTEM RESET]</span>
          <span>${new Date().toLocaleTimeString()}</span>
        </div>
        <div class="log-content">Simulation logs and internal algorithm caches cleared.</div>
      </div>
    `;
    
    chartDataAllowed.fill(0);
    chartDataBlocked.fill(0);
    drawSparkline();
  }

  // --- Auto-Storm logic ---
  function startStorm() {
    const rate = parseInt(inpStormRate.value);
    const intervalMs = 1000 / rate;
    
    stormActive = true;
    btnStormRequest.textContent = 'Stop Storm';
    btnStormRequest.classList.add('active');
    stormControlGroup.style.display = 'block';
    
    stormInterval = setInterval(() => {
      sendMockRequest();
    }, intervalMs);
  }

  function stopStorm() {
    stormActive = false;
    btnStormRequest.textContent = 'Auto-Storm';
    btnStormRequest.classList.remove('active');
    stormControlGroup.style.display = 'none';
    clearInterval(stormInterval);
  }

  function toggleStorm() {
    if (stormActive) {
      stopStorm();
    } else {
      startStorm();
    }
  }

  // --- Sparkline rolling graph renderer ---
  function updateSparklineBins() {
    const now = Date.now();
    if (now - lastChartBinTime >= 1000) {
      // Shift bins
      chartDataAllowed.shift();
      chartDataAllowed.push(0);
      
      chartDataBlocked.shift();
      chartDataBlocked.push(0);
      
      lastChartBinTime = now;
      drawSparkline();
    }
  }

  function drawSparkline() {
    const allowedPath = document.getElementById('chartPathAllowed');
    const blockedPath = document.getElementById('chartPathBlocked');
    
    // Find max height for scaling
    const maxVal = Math.max(5, ...chartDataAllowed, ...chartDataBlocked);
    const width = 100;
    const height = 40;
    const padding = 2;
    
    const step = width / (chartBinCount - 1);
    
    let pointsAllowed = '';
    let pointsBlocked = '';
    
    for (let i = 0; i < chartBinCount; i++) {
      const x = i * step;
      
      // Flip coordinate since SVG y=0 is top
      const yAllowed = height - padding - (chartDataAllowed[i] / maxVal) * (height - 2 * padding);
      const yBlocked = height - padding - (chartDataBlocked[i] / maxVal) * (height - 2 * padding);
      
      if (i === 0) {
        pointsAllowed = `M ${x} ${yAllowed}`;
        pointsBlocked = `M ${x} ${yBlocked}`;
      } else {
        pointsAllowed += ` L ${x} ${yAllowed}`;
        pointsBlocked += ` L ${x} ${yBlocked}`;
      }
    }
    
    // Close paths for gradient fills
    const filledAllowed = `${pointsAllowed} L 100 ${height} L 0 ${height} Z`;
    const filledBlocked = `${pointsBlocked} L 100 ${height} L 0 ${height} Z`;
    
    allowedPath.setAttribute('d', filledAllowed);
    blockedPath.setAttribute('d', filledBlocked);
  }

  // --- REAL-TIME RENDER CLOCK (Ticks at ~30FPS) ---
  function startVisualizerClock() {
    function tick() {
      const now = Date.now() + simulatedTimeOffset;
      updateSparklineBins();
      renderActiveVisualizerState(now);
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  function renderActiveVisualizerState(now) {
    const limiter = limiters[activeAlgoName];
    const clientState = limiter.clients.get(clientIdInput.value);
    
    if (activeAlgoName === 'TokenBucket') {
      renderTokenBucket(limiter, clientState, now);
    } else if (activeAlgoName === 'LeakyBucket') {
      renderLeakyBucket(limiter, clientState, now);
    } else if (activeAlgoName === 'FixedWindow') {
      renderFixedWindow(limiter, clientState, now);
    } else if (activeAlgoName === 'SlidingWindowLog') {
      renderSlidingWindowLog(limiter, clientState, now);
    } else if (activeAlgoName === 'SlidingWindowCounter') {
      renderSlidingWindowCounter(limiter, clientState, now);
    }
  }

  // Visual Renderer for Token Bucket
  function renderTokenBucket(limiter, clientState, now) {
    const capacity = limiter.capacity;
    let currentTokens = capacity;
    
    if (clientState) {
      const elapsedSeconds = Math.max(0, (now - clientState.lastRefillTime) / 1000);
      currentTokens = Math.min(capacity, clientState.tokens + elapsedSeconds * limiter.refillRate);
    }
    
    const countFloor = Math.floor(currentTokens);
    tokenBucketCount.textContent = countFloor;
    
    // Re-synchronize DOM balls in frame
    const currentBallsCount = tokenBucketFrame.children.length;
    if (currentBallsCount < countFloor) {
      // Add balls
      for (let i = 0; i < countFloor - currentBallsCount; i++) {
        const sphere = document.createElement('div');
        sphere.className = 'token-sphere';
        tokenBucketFrame.appendChild(sphere);
      }
    } else if (currentBallsCount > countFloor) {
      // Remove balls
      for (let i = 0; i < currentBallsCount - countFloor; i++) {
        if (tokenBucketFrame.firstChild) {
          tokenBucketFrame.removeChild(tokenBucketFrame.firstChild);
        }
      }
    }
  }

  // Visual Renderer for Leaky Bucket
  function renderLeakyBucket(limiter, clientState, now) {
    const capacity = limiter.capacity;
    let currentWater = 0;
    
    if (clientState) {
      const elapsedSeconds = Math.max(0, (now - clientState.lastLeakTime) / 1000);
      currentWater = Math.max(0, clientState.waterLevel - elapsedSeconds * limiter.leakRate);
    }
    
    leakyBucketCount.textContent = currentWater.toFixed(1);
    
    // Set heights in percentage
    const fillPercent = Math.min(100, (currentWater / capacity) * 100);
    leakyBucketWater.style.height = `${fillPercent}%`;
    
    // Trigger droplet animation leaks
    if (currentWater > 0) {
      const intervalMs = 1000 / limiter.leakRate;
      if (now - lastDripTime >= intervalMs) {
        lastDripTime = now;
        triggerDropletDrip();
      }
    }
  }

  function triggerDropletDrip() {
    // Re-trigger leak drip animation
    droplet.classList.remove('drip');
    void droplet.offsetWidth; // Trigger reflow
    droplet.classList.add('drip');
  }

  // Visual Renderer for Fixed Window
  function renderFixedWindow(limiter, clientState, now) {
    const limit = limiter.limit;
    const windowSize = limiter.windowSize;
    
    const currentWindowStart = Math.floor(now / windowSize) * windowSize;
    let count = 0;
    
    if (clientState && clientState.windowStart === currentWindowStart) {
      count = clientState.count;
    }
    
    // Render window cells
    // We only redraw cell nodes if limit parameter changed, to prevent page jitter
    const gridCellCount = fixedWindowGrid.children.length;
    if (gridCellCount !== limit) {
      fixedWindowGrid.innerHTML = '';
      for (let i = 0; i < limit; i++) {
        const cell = document.createElement('div');
        cell.className = 'grid-cell';
        cell.textContent = i + 1;
        fixedWindowGrid.appendChild(cell);
      }
    }

    // Color code cells based on current window traffic counts
    const cells = fixedWindowGrid.children;
    for (let i = 0; i < limit; i++) {
      if (i < count) {
        // Filled
        if (count > limit) {
          cells[i].className = 'grid-cell active-over';
        } else {
          cells[i].className = 'grid-cell active-fill';
        }
      } else {
        cells[i].className = 'grid-cell';
      }
    }

    // Calculate window countdown timer bar
    const timeRemainingMs = Math.max(0, (currentWindowStart + windowSize) - now);
    const progressPercent = (timeRemainingMs / windowSize) * 100;
    
    fixedWindowTimerBar.style.width = `${progressPercent}%`;
    fixedWindowTimerVal.textContent = `${(timeRemainingMs / 1000).toFixed(1)}s`;
  }

  // Visual Renderer for Sliding Window Log
  function renderSlidingWindowLog(limiter, clientState, now) {
    const windowSize = limiter.windowSize;
    const cutoffTime = now - windowSize;
    
    // We show nodes between now - windowSize * 1.3 (expired) and now (fresh)
    const viewStartTime = now - windowSize * 1.3;
    
    slidingLogNodes.innerHTML = '';
    
    if (clientState) {
      clientState.forEach(timestamp => {
        // Draw node if within our scrolling frame view
        if (timestamp >= viewStartTime && timestamp <= now) {
          const ratio = (timestamp - viewStartTime) / (now - viewStartTime);
          const posPercent = ratio * 100;
          
          const node = document.createElement('div');
          node.className = 'timeline-node';
          node.style.left = `${posPercent}%`;
          
          // Mark expired nodes (left side of dashed active window threshold)
          if (timestamp < cutoffTime) {
            node.classList.add('expired');
          }
          
          // Tooltip on hover
          node.setAttribute('title', `Request timestamp: ${new Date(timestamp).toLocaleTimeString()}`);
          
          slidingLogNodes.appendChild(node);
        }
      });
    }

    // Set position of dashed range box
    // Dashed range covers from now - windowSize (cutoff) to now.
    // Cutoff time position:
    const cutoffRatio = (cutoffTime - viewStartTime) / (now - viewStartTime);
    slidingLogWindowRange.style.left = `${cutoffRatio * 100}%`;
    slidingLogWindowRange.style.width = `${(1 - cutoffRatio) * 100}%`;
  }

  // Visual Renderer for Sliding Window Counter
  function renderSlidingWindowCounter(limiter, clientState, now) {
    const windowSize = limiter.windowSize;
    const currentWindowStart = Math.floor(now / windowSize) * windowSize;
    
    let prevCount = 0;
    let currentCount = 0;
    
    if (clientState) {
      if (clientState.currentWindowStart === currentWindowStart) {
        currentCount = clientState.currentCount;
        prevCount = clientState.prevCount;
      } else if (currentWindowStart - clientState.currentWindowStart === windowSize) {
        prevCount = clientState.currentCount;
        currentCount = 0;
      }
    }
    
    // Math formulas weights
    const timePassed = now - currentWindowStart;
    const currentWeight = timePassed / windowSize;
    const prevWeight = 1 - currentWeight;
    
    slideCountPrev.textContent = prevCount;
    slideWeightPrev.textContent = `Weight: ${Math.round(prevWeight * 100)}%`;
    
    slideCountCurr.textContent = currentCount;
    slideWeightCurr.textContent = `Weight: ${Math.round(currentWeight * 100)}%`;
    
    const estimated = Math.floor(prevCount * prevWeight + currentCount);
    slideMathSum.innerHTML = `
      (${prevCount} &times; ${prevWeight.toFixed(2)}) + ${currentCount} = 
      <span style="color: var(--accent-cyan); font-weight: 800;">${estimated} requests</span> estimated limit
    `;
  }

  // --- Education Info Text Sync ---
  const educationalCopy = {
    TokenBucket: {
      how: 'Tokens fill a bucket at a constant rate (refill rate). When a client sends a request, it tries to consume tokens equal to the request cost. If enough tokens exist, the request is processed, else it is blocked.',
      pros: 'Superb memory efficiency and lightning-fast operations. It allows bursts of requests (up to the bucket size) while ensuring that, long-term, traffic adheres to the average refill speed.',
      cons: 'If rules are set with very high burst capacities, it can cause downstream databases or microservices to choke during unexpected spikes.'
    },
    LeakyBucket: {
      how: 'Imagine a bucket with a small hole in the bottom. Requests fill the bucket. The bucket leaks them at a constant rate. If the bucket overflows, new incoming requests are immediately dropped/rejected.',
      pros: 'Perfect for strict traffic shaping. It smooths out bursty requests entirely, enforcing a steady, predictable pace of server processing.',
      cons: 'Increases delay/latency for standard traffic, and configuration parameters require careful tuning to prevent starving clients under mild peak loads.'
    },
    FixedWindow: {
      how: 'Time is divided into set blocks (e.g. 10 seconds). Each block has a counter. When a request comes, the system increments the counter for the current block. If it exceeds the limit, the request is denied until the window resets.',
      pros: 'Extremely simple to implement and highly memory efficient since we only store a single timestamp key and a count number per client.',
      cons: 'Suffer from "double-bursts" at window edges. A client can dump their entire limit at the end of Window A, and another limit at the start of Window B, double-throttling the API within a short timeframe.'
    },
    SlidingWindowLog: {
      how: 'Every client request timestamp is logged into a list. For each request, the system sweeps the log, drops timestamps older than the sliding window timeframe (e.g., last 10s), and counts remaining list logs to authorize requests.',
      pros: 'Absolutely accurate. Eliminates the double-burst edge cases present in fixed window algorithms.',
      cons: 'Expensive memory footprint. Storing every single request timestamp for thousands of active concurrent clients can exhaust memory in production Redis/cache pools.'
    },
    SlidingWindowCounter: {
      how: 'Calculates the estimated count by combining the previous window\'s count and the current window\'s count. Estimates requests based on the time position inside the current window.',
      pros: 'Combines the low-memory footprint of Fixed Windows with the accuracy of Sliding Logs, without storing lists of timestamps.',
      cons: 'Calculates using a weighted estimation mathematical guess. Assumes traffic is distributed evenly over the window, which can occasionally let slight spikes slip past.'
    }
  };

  function updateEducationalInfo() {
    const copy = educationalCopy[activeAlgoName];
    infoHowItWorks.textContent = copy.how;
    infoPros.textContent = copy.pros;
    infoCons.textContent = copy.cons;
  }

  // --- Code Exporters Output Templates ---
  const codeTemplates = {
    'express-memory': {
      'TokenBucket': `/**
 * Express Middleware: Token Bucket Rate Limiter (In-Memory)
 */
const express = require('express');
const app = express();

const clients = new Map(); // Store client buckets
const CAPACITY = 10;
const REFILL_RATE = 2; // Tokens per second

const tokenBucketMiddleware = (req, res, next) => {
  const ip = req.ip;
  const now = Date.now();

  if (!clients.has(ip)) {
    clients.set(ip, { tokens: CAPACITY, lastRefill: now });
  }

  const client = clients.get(ip);
  const elapsed = (now - client.lastRefill) / 1000;
  
  // Refill tokens
  const refilled = client.tokens + elapsed * REFILL_RATE;
  client.tokens = Math.min(CAPACITY, refilled);
  client.lastRefill = now;

  const cost = 1;
  if (client.tokens >= cost) {
    client.tokens -= cost;
    res.setHeader('X-RateLimit-Limit', CAPACITY);
    res.setHeader('X-RateLimit-Remaining', Math.floor(client.tokens));
    res.setHeader('X-RateLimit-Reset', Math.ceil((CAPACITY - client.tokens) / REFILL_RATE));
    return next();
  }

  const secondsToNext = Math.ceil((cost - client.tokens) / REFILL_RATE);
  res.setHeader('Retry-After', secondsToNext);
  res.status(429).json({ error: 'Too Many Requests', retryAfter: secondsToNext });
};

app.get('/api', tokenBucketMiddleware, (req, res) => {
  res.send('Success!');
});`,
      'LeakyBucket': `/**
 * Express Middleware: Leaky Bucket Rate Limiter (In-Memory Meter)
 */
const express = require('express');
const app = express();

const clients = new Map();
const CAPACITY = 10; // Max queue buffer depth
const LEAK_RATE = 2; // Leaks (processes) per second

const leakyBucketMiddleware = (req, res, next) => {
  const ip = req.ip;
  const now = Date.now();

  if (!clients.has(ip)) {
    clients.set(ip, { waterLevel: 0, lastLeak: now });
  }

  const client = clients.get(ip);
  const elapsed = (now - client.lastLeak) / 1000;
  
  // Leak/process requests
  const leaked = elapsed * LEAK_RATE;
  client.waterLevel = Math.max(0, client.waterLevel - leaked);
  client.lastLeak = now;

  const cost = 1;
  if (client.waterLevel + cost <= CAPACITY) {
    client.waterLevel += cost;
    res.setHeader('X-RateLimit-Limit', CAPACITY);
    res.setHeader('X-RateLimit-Remaining', Math.floor(CAPACITY - client.waterLevel));
    res.setHeader('X-RateLimit-Reset', Math.ceil(client.waterLevel / LEAK_RATE));
    return next();
  }

  const secondsToNext = Math.ceil(((client.waterLevel + cost) - CAPACITY) / LEAK_RATE);
  res.setHeader('Retry-After', secondsToNext);
  res.status(429).json({ error: 'Queue Overflow / Busy', retryAfter: secondsToNext });
};`,
      'FixedWindow': `/**
 * Express Middleware: Fixed Window Counter (In-Memory)
 */
const express = require('express');
const app = express();

const clients = new Map();
const LIMIT = 10;
const WINDOW_SIZE_MS = 10000; // 10s Window

const fixedWindowMiddleware = (req, res, next) => {
  const ip = req.ip;
  const now = Date.now();
  const currentWindowStart = Math.floor(now / WINDOW_SIZE_MS) * WINDOW_SIZE_MS;

  if (!clients.has(ip)) {
    clients.set(ip, { windowStart: currentWindowStart, count: 0 });
  }

  const client = clients.get(ip);

  // Shift/reset window
  if (client.windowStart !== currentWindowStart) {
    client.windowStart = currentWindowStart;
    client.count = 0;
  }

  const cost = 1;
  if (client.count + cost <= LIMIT) {
    client.count += cost;
    const remaining = LIMIT - client.count;
    const resetTime = Math.ceil((currentWindowStart + WINDOW_SIZE_MS - now) / 1000);
    
    res.setHeader('X-RateLimit-Limit', LIMIT);
    res.setHeader('X-RateLimit-Remaining', remaining);
    res.setHeader('X-RateLimit-Reset', resetTime);
    return next();
  }

  const resetTime = Math.ceil((currentWindowStart + WINDOW_SIZE_MS - now) / 1000);
  res.setHeader('Retry-After', resetTime);
  res.status(429).json({ error: 'Too Many Requests', retryAfter: resetTime });
};`,
      'SlidingWindowLog': `/**
 * Express Middleware: Sliding Window Log (In-Memory)
 */
const express = require('express');
const app = express();

const clients = new Map();
const LIMIT = 10;
const WINDOW_SIZE_MS = 10000; // 10s Window

const slidingLogMiddleware = (req, res, next) => {
  const ip = req.ip;
  const now = Date.now();
  const cutoff = now - WINDOW_SIZE_MS;

  if (!clients.has(ip)) {
    clients.set(ip, []);
  }

  let log = clients.get(ip);
  
  // Filter out expired timestamps
  log = log.filter(timestamp => timestamp > cutoff);

  const cost = 1;
  if (log.length + cost <= LIMIT) {
    log.push(now);
    clients.set(ip, log);

    const remaining = LIMIT - log.length;
    res.setHeader('X-RateLimit-Limit', LIMIT);
    res.setHeader('X-RateLimit-Remaining', remaining);
    res.setHeader('X-RateLimit-Reset', Math.ceil(WINDOW_SIZE_MS / 1000));
    return next();
  }

  const oldestLog = log[0] || now;
  const retryAfter = Math.ceil((oldestLog + WINDOW_SIZE_MS - now) / 1000);
  
  res.setHeader('Retry-After', retryAfter);
  res.status(429).json({ error: 'Limit Exceeded', retryAfter });
};`,
      'SlidingWindowCounter': `/**
 * Express Middleware: Sliding Window Counter (In-Memory Estimation)
 */
const express = require('express');
const app = express();

const clients = new Map();
const LIMIT = 10;
const WINDOW_SIZE_MS = 10000; // 10s Window

const slidingCounterMiddleware = (req, res, next) => {
  const ip = req.ip;
  const now = Date.now();
  const currentWindowStart = Math.floor(now / WINDOW_SIZE_MS) * WINDOW_SIZE_MS;

  if (!clients.has(ip)) {
    clients.set(ip, { currentWindowStart, currentCount: 0, prevCount: 0 });
  }

  const client = clients.get(ip);

  // Shift windows forward
  if (client.currentWindowStart !== currentWindowStart) {
    if (currentWindowStart - client.currentWindowStart === WINDOW_SIZE_MS) {
      client.prevCount = client.currentCount;
    } else {
      client.prevCount = 0;
    }
    client.currentCount = 0;
    client.currentWindowStart = currentWindowStart;
  }

  const timePassed = now - currentWindowStart;
  const currentWeight = timePassed / WINDOW_SIZE_MS;
  const prevWeight = 1 - currentWeight;

  const estimatedCount = Math.floor(client.prevCount * prevWeight + client.currentCount);
  const cost = 1;

  if (estimatedCount + cost <= LIMIT) {
    client.currentCount += cost;
    const remaining = LIMIT - (estimatedCount + cost);
    const resetTime = Math.ceil((currentWindowStart + WINDOW_SIZE_MS - now) / 1000);

    res.setHeader('X-RateLimit-Limit', LIMIT);
    res.setHeader('X-RateLimit-Remaining', remaining);
    res.setHeader('X-RateLimit-Reset', resetTime);
    return next();
  }

  const resetTime = Math.ceil((currentWindowStart + WINDOW_SIZE_MS - now) / 1000);
  res.setHeader('Retry-After', resetTime);
  res.status(429).json({ error: 'Too Many Requests', retryAfter: resetTime });
};`
    },
    'express-redis': {
      'TokenBucket': `/**
 * Redis-Backed Rate Limiting (Token Bucket Middleware via Lua Scripting)
 */
const Redis = require('ioredis');
const redis = new Redis(); // Connects locally

const LIMIT = 10;
const REFILL_RATE = 2; // tokens/second

// Using a Lua script ensures atomic updates inside Redis
const tokenBucketScript = \`
  local key = KEYS[1]
  local capacity = tonumber(ARGV[1])
  local refill_rate = tonumber(ARGV[2])
  local now = tonumber(ARGV[3])
  local cost = tonumber(ARGV[4])

  -- Retrieve current bucket values
  local data = redis.call("HMGET", key, "tokens", "last_refill")
  local tokens = tonumber(data[1])
  local last_refill = tonumber(data[2])

  if not tokens then
    tokens = capacity
    last_refill = now
  else
    local elapsed = math.max(0, (now - last_refill) / 1000)
    tokens = math.min(capacity, tokens + elapsed * refill_rate)
  end

  if tokens >= cost then
    tokens = tokens - cost
    redis.call("HMSET", key, "tokens", tokens, "last_refill", now)
    redis.call("EXPIRE", key, math.ceil((capacity - tokens) / refill_rate) + 60)
    return {1, math.floor(tokens)}
  else
    redis.call("HMSET", key, "tokens", tokens, "last_refill", now)
    return {0, math.floor(tokens)}
  end
\`;

const redisLimiter = async (req, res, next) => {
  const key = \`rate_limit:\${req.ip}\`;
  const now = Date.now();

  const [allowed, remaining] = await redis.eval(
    tokenBucketScript, 1, key, LIMIT, REFILL_RATE, now, 1
  );

  if (allowed === 1) {
    res.setHeader('X-RateLimit-Limit', LIMIT);
    res.setHeader('X-RateLimit-Remaining', remaining);
    return next();
  }

  res.status(429).json({ error: 'Too Many Requests' });
};`,
      'LeakyBucket': `/**
 * Redis-Backed Leaky Bucket (Atomic Meter)
 */
const Redis = require('ioredis');
const redis = new Redis();

const CAPACITY = 10;
const LEAK_RATE = 2; // per second

const leakyScript = \`
  local key = KEYS[1]
  local capacity = tonumber(ARGV[1])
  local leak_rate = tonumber(ARGV[2])
  local now = tonumber(ARGV[3])
  local cost = tonumber(ARGV[4])

  local data = redis.call("HMGET", key, "water", "last_leak")
  local water = tonumber(data[1]) or 0
  local last_leak = tonumber(data[2]) or now

  local elapsed = (now - last_leak) / 1000
  water = math.max(0, water - elapsed * leak_rate)

  if water + cost <= capacity then
    water = water + cost
    redis.call("HMSET", key, "water", water, "last_leak", now)
    return {1, math.floor(capacity - water)}
  else
    return {0, math.floor(capacity - water)}
  end
\`;`,
      'FixedWindow': `/**
 * Redis-Backed Fixed Window Rate Limiting (Using INCR & EXPIRE)
 */
const Redis = require('ioredis');
const redis = new Redis();

const LIMIT = 10;
const WINDOW_SIZE_SEC = 10;

const redisFixedWindow = async (req, res, next) => {
  const ip = req.ip;
  const windowId = Math.floor(Date.now() / (WINDOW_SIZE_SEC * 1000));
  const key = \`limit:\${ip}:\${windowId}\`;

  const count = await redis.incr(key);

  if (count === 1) {
    // Set expiry on new keys
    await redis.expire(key, WINDOW_SIZE_SEC);
  }

  if (count <= LIMIT) {
    res.setHeader('X-RateLimit-Limit', LIMIT);
    res.setHeader('X-RateLimit-Remaining', LIMIT - count);
    return next();
  }

  res.status(429).json({ error: 'Too Many Requests' });
};`,
      'SlidingWindowLog': `/**
 * Redis-Backed Sliding Window Log (Using Redis Sorted Sets - ZSET)
 */
const Redis = require('ioredis');
const redis = new Redis();

const LIMIT = 10;
const WINDOW_SIZE_SEC = 10;

const redisSlidingLog = async (req, res, next) => {
  const ip = req.ip;
  const key = \`ratelimit:\${ip}\`;
  const now = Date.now();
  const cutoff = now - (WINDOW_SIZE_SEC * 1000);

  // Multi command transaction ensures atomicity
  const multi = redis.multi();
  
  // 1. Remove expired timestamps
  multi.zremrangebyscore(key, 0, cutoff);
  // 2. Add current request timestamp
  multi.zadd(key, now, now);
  // 3. Count remaining valid logs
  multi.zcard(key);
  // 4. Set expiry to cleanup key
  multi.expire(key, WINDOW_SIZE_SEC + 5);

  const results = await multi.exec();
  const currentCount = results[2][1];

  if (currentCount <= LIMIT) {
    res.setHeader('X-RateLimit-Limit', LIMIT);
    res.setHeader('X-RateLimit-Remaining', LIMIT - currentCount);
    return next();
  }

  // Over limit: delete the key we just added to avoid inflating count
  await redis.zrem(key, now);
  res.status(429).json({ error: 'Too Many Requests' });
};`,
      'SlidingWindowCounter': `/**
 * Redis-Backed Sliding Window Counter (Atomic approximation)
 */
const Redis = require('ioredis');
const redis = new Redis();

const LIMIT = 10;
const WINDOW_SEC = 10;

const slidingCounterScript = \`
  local ip = KEYS[1]
  local window_sec = tonumber(ARGV[1])
  local now = tonumber(ARGV[2])
  local limit = tonumber(ARGV[3])

  local current_window = math.floor(now / (window_sec * 1000))
  local prev_window = current_window - 1

  local curr_key = "lim:" .. ip .. ":" .. current_window
  local prev_key = "lim:" .. ip .. ":" .. prev_window

  local curr_count = tonumber(redis.call("GET", curr_key) or 0)
  local prev_count = tonumber(redis.call("GET", prev_key) or 0)

  local time_passed = now % (window_sec * 1000)
  local weight = time_passed / (window_sec * 1000)
  local estimated = math.floor(prev_count * (1 - weight) + curr_count)

  if estimated < limit then
    redis.call("INCR", curr_key)
    redis.call("EXPIRE", curr_key, window_sec * 2)
    return {1, limit - estimated - 1}
  else
    return {0, limit - estimated}
  end
\`;`
    },
    'algorithm-impl': {
      'TokenBucket': `/**
 * Pure ES6 Class: Token Bucket Algorithm (Reference)
 */
class TokenBucket {
  constructor(capacity, refillRate) {
    this.capacity = capacity;
    this.refillRate = refillRate; // tokens per second
    this.tokens = capacity;
    this.lastRefill = Date.now();
  }

  consume(cost = 1) {
    const now = Date.now();
    const elapsed = (now - this.lastRefill) / 1000;
    
    // Refill tokens
    this.tokens = Math.min(this.capacity, this.tokens + elapsed * this.refillRate);
    this.lastRefill = now;

    if (this.tokens >= cost) {
      this.tokens -= cost;
      return { allowed: true, remaining: this.tokens };
    }
    return { allowed: false, remaining: this.tokens };
  }
}`,
      'LeakyBucket': `/**
 * Pure ES6 Class: Leaky Bucket Algorithm (Reference Meter)
 */
class LeakyBucket {
  constructor(capacity, leakRate) {
    this.capacity = capacity; // Bucket depth
    this.leakRate = leakRate; // Leaks per second
    this.waterLevel = 0;
    this.lastLeak = Date.now();
  }

  consume(cost = 1) {
    const now = Date.now();
    const elapsed = (now - this.lastLeak) / 1000;
    
    // Leak water
    this.waterLevel = Math.max(0, this.waterLevel - elapsed * this.leakRate);
    this.lastLeak = now;

    if (this.waterLevel + cost <= this.capacity) {
      this.waterLevel += cost;
      return { allowed: true, remaining: this.capacity - this.waterLevel };
    }
    return { allowed: false, remaining: this.capacity - this.waterLevel };
  }
}`,
      'FixedWindow': `/**
 * Pure ES6 Class: Fixed Window Counter (Reference)
 */
class FixedWindow {
  constructor(limit, windowSizeMs) {
    this.limit = limit;
    this.windowSize = windowSizeMs;
    this.windowStart = Math.floor(Date.now() / windowSizeMs) * windowSizeMs;
    this.count = 0;
  }

  consume(cost = 1) {
    const now = Date.now();
    const currentWindow = Math.floor(now / this.windowSize) * this.windowSize;

    if (this.windowStart !== currentWindow) {
      this.windowStart = currentWindow;
      this.count = 0;
    }

    if (this.count + cost <= this.limit) {
      this.count += cost;
      return { allowed: true, remaining: this.limit - this.count };
    }
    return { allowed: false, remaining: this.limit - this.count };
  }
}`,
      'SlidingWindowLog': `/**
 * Pure ES6 Class: Sliding Window Log (Reference)
 */
class SlidingWindowLog {
  constructor(limit, windowSizeMs) {
    this.limit = limit;
    this.windowSize = windowSizeMs;
    this.log = []; // timestamps list
  }

  consume(cost = 1) {
    const now = Date.now();
    const cutoff = now - this.windowSize;
    
    // Prune logs
    this.log = this.log.filter(t => t > cutoff);

    if (this.log.length + cost <= this.limit) {
      for (let i=0; i<cost; i++) this.log.push(now);
      return { allowed: true, remaining: this.limit - this.log.length };
    }
    return { allowed: false, remaining: this.limit - this.log.length };
  }
}`,
      'SlidingWindowCounter': `/**
 * Pure ES6 Class: Sliding Window Counter (Reference Estimation)
 */
class SlidingWindowCounter {
  constructor(limit, windowSizeMs) {
    this.limit = limit;
    this.windowSize = windowSizeMs;
    this.currentWindowStart = Math.floor(Date.now() / windowSizeMs) * windowSizeMs;
    this.currentCount = 0;
    this.prevCount = 0;
  }

  consume(cost = 1) {
    const now = Date.now();
    const windowStart = Math.floor(now / this.windowSize) * this.windowSize;

    if (this.currentWindowStart !== windowStart) {
      if (windowStart - this.currentWindowStart === this.windowSize) {
        this.prevCount = this.currentCount;
      } else {
        this.prevCount = 0;
      }
      this.currentCount = 0;
      this.currentWindowStart = windowStart;
    }

    const timePassed = now - windowStart;
    const weight = timePassed / this.windowSize;
    const estimated = Math.floor(this.prevCount * (1 - weight) + this.currentCount);

    if (estimated + cost <= this.limit) {
      this.currentCount += cost;
      return { allowed: true, remaining: this.limit - (estimated + cost) };
    }
    return { allowed: false, remaining: this.limit - estimated };
  }
}`
    }
  };

  let activeCodeLang = 'express-memory';

  function updateCodeDisplay() {
    const langObj = codeTemplates[activeCodeLang];
    if (langObj && langObj[activeAlgoName]) {
      codeViewer.textContent = langObj[activeAlgoName];
    } else {
      codeViewer.textContent = 'Code template not available.';
    }
  }

  function handleCodeLangTabClick(e) {
    if (!e.target.classList.contains('code-tab')) return;
    
    // Toggle active classes
    Array.from(codeTabs.children).forEach(tab => tab.classList.remove('active'));
    e.target.classList.add('active');
    
    activeCodeLang = e.target.getAttribute('data-lang');
    updateCodeDisplay();
  }

  function copyCodeToClipboard() {
    const text = codeViewer.textContent;
    navigator.clipboard.writeText(text).then(() => {
      const originalText = btnCopyCode.innerHTML;
      btnCopyCode.innerHTML = `
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
        Copied!
      `;
      btnCopyCode.style.borderColor = 'var(--status-success)';
      btnCopyCode.style.color = 'var(--status-success)';
      
      setTimeout(() => {
        btnCopyCode.innerHTML = originalText;
        btnCopyCode.style.borderColor = '';
        btnCopyCode.style.color = '';
      }, 2000);
    }).catch(err => {
      console.error('Failed to copy text: ', err);
      alert('Could not copy code to clipboard.');
    });
  }

  // --- UI Event Listeners Setup ---
  
  // Algorithm selection tabs
  algoTabs.addEventListener('click', (e) => {
    if (!e.target.classList.contains('algo-tab')) return;
    
    Array.from(algoTabs.children).forEach(tab => tab.classList.remove('active'));
    e.target.classList.add('active');
    
    activeAlgoName = e.target.getAttribute('data-algo');
    updateActiveView();
  });

  // Code selection tabs
  codeTabs.addEventListener('click', handleCodeLangTabClick);
  btnCopyCode.addEventListener('click', copyCodeToClipboard);

  // Sync range sliders with numeric feedback tags
  inpCapacity.addEventListener('input', syncFormValues);
  inpRate.addEventListener('input', syncFormValues);
  inpWindow.addEventListener('input', syncFormValues);
  inpCost.addEventListener('input', syncFormValues);
  inpStormRate.addEventListener('input', () => {
    syncFormValues();
    if (stormActive) {
      stopStorm();
      startStorm();
    }
  });

  // Client profile selector
  clientProfile.addEventListener('change', applyClientProfile);

  // Trigger single request
  btnSendRequest.addEventListener('click', sendMockRequest);

  // Trigger storm requests
  btnStormRequest.addEventListener('click', toggleStorm);

  // State clear
  btnClearState.addEventListener('click', clearAllState);
  
  // Clear Logs
  btnClearLogs.addEventListener('click', () => {
    consoleLogs.innerHTML = '';
  });

  // Initialize
  reinitializeLimiters();
  applyClientProfile();
  drawSparkline();
  startVisualizerClock();

});
