/**
 * LimiterX - Core Rate Limiting Algorithms
 * These classes implement the stateful rate limiting rules on a per-client basis.
 * Timestamps are passed explicitly to allow running simulated clocks/storms.
 */

// Token Bucket Algorithm
class TokenBucketLimiter {
  constructor(config = {}) {
    this.capacity = config.capacity || 10;          // Max tokens
    this.refillRate = config.refillRate || 2;        // Tokens refilled per second
    this.clients = new Map();                        // clientId -> { tokens, lastRefillTime }
  }

  updateConfig(config) {
    this.capacity = config.capacity || this.capacity;
    this.refillRate = config.refillRate || this.refillRate;
    this.reset();
  }

  reset() {
    this.clients.clear();
  }

  tryConsume(clientId, cost, timestamp) {
    if (!this.clients.has(clientId)) {
      this.clients.set(clientId, {
        tokens: this.capacity,
        lastRefillTime: timestamp
      });
    }

    const client = this.clients.get(clientId);
    const elapsedSeconds = Math.max(0, (timestamp - client.lastRefillTime) / 1000);
    
    // Refill tokens
    const refilledTokens = client.tokens + elapsedSeconds * this.refillRate;
    const currentTokens = Math.min(this.capacity, refilledTokens);

    let allowed = false;
    let newTokens = currentTokens;
    let timeToRefillOne = 1 / this.refillRate;

    if (currentTokens >= cost) {
      newTokens = currentTokens - cost;
      client.tokens = newTokens;
      client.lastRefillTime = timestamp;
      allowed = true;
    } else {
      // Just record refill time but don't deduct since request is blocked
      client.tokens = currentTokens;
      client.lastRefillTime = timestamp;
    }

    const remaining = Math.max(0, Math.floor(newTokens));
    // Time until bucket is completely full again
    const secondsToFull = Math.max(0, (this.capacity - newTokens) / this.refillRate);
    // Time until we have enough tokens for another request of this cost
    const secondsToNext = allowed ? 0 : Math.max(0, (cost - currentTokens) / this.refillRate);

    return {
      allowed,
      remaining,
      limit: this.capacity,
      resetSeconds: Math.ceil(secondsToFull),
      retryAfterSeconds: allowed ? 0 : Math.ceil(secondsToNext),
      meta: {
        tokensBefore: currentTokens,
        tokensAfter: newTokens,
        elapsedSeconds,
        capacity: this.capacity,
        refillRate: this.refillRate
      }
    };
  }
}

// Leaky Bucket Algorithm (as a Traffic Shaper / Queue buffer)
class LeakyBucketLimiter {
  constructor(config = {}) {
    this.capacity = config.capacity || 10;          // Buffer/queue capacity
    this.leakRate = config.leakRate || 2;            // Leaks/processes per second
    this.clients = new Map();                        // clientId -> { waterLevel, lastLeakTime }
  }

  updateConfig(config) {
    this.capacity = config.capacity || this.capacity;
    this.leakRate = config.leakRate || this.leakRate;
    this.reset();
  }

  reset() {
    this.clients.clear();
  }

  tryConsume(clientId, cost, timestamp) {
    if (!this.clients.has(clientId)) {
      this.clients.set(clientId, {
        waterLevel: 0, // 0 = empty bucket (ready for requests)
        lastLeakTime: timestamp
      });
    }

    const client = this.clients.get(clientId);
    const elapsedSeconds = Math.max(0, (timestamp - client.lastLeakTime) / 1000);
    
    // Leak water (requests processed)
    const leakedWater = elapsedSeconds * this.leakRate;
    const currentWater = Math.max(0, client.waterLevel - leakedWater);

    let allowed = false;
    let newWater = currentWater;

    // If adding this request doesn't overflow the bucket, accept it
    if (currentWater + cost <= this.capacity) {
      newWater = currentWater + cost;
      client.waterLevel = newWater;
      client.lastLeakTime = timestamp;
      allowed = true;
    } else {
      client.waterLevel = currentWater;
      client.lastLeakTime = timestamp;
    }

    // Remaining capacity in the bucket
    const remainingCapacity = this.capacity - newWater;
    // Time until bucket is completely empty
    const secondsToEmpty = newWater / this.leakRate;
    // Time until we leak enough water to accommodate a request of this cost
    const secondsToNext = allowed ? 0 : ((currentWater + cost) - this.capacity) / this.leakRate;

    return {
      allowed,
      remaining: Math.max(0, Math.floor(remainingCapacity)),
      limit: this.capacity,
      resetSeconds: Math.ceil(secondsToEmpty),
      retryAfterSeconds: allowed ? 0 : Math.ceil(secondsToNext),
      meta: {
        waterBefore: currentWater,
        waterAfter: newWater,
        elapsedSeconds,
        capacity: this.capacity,
        leakRate: this.leakRate
      }
    };
  }
}

// Fixed Window Counter Algorithm
class FixedWindowLimiter {
  constructor(config = {}) {
    this.limit = config.limit || 10;                // Max requests per window
    this.windowSize = config.windowSize || 10000;    // Window size in ms (e.g., 10000ms = 10s)
    this.clients = new Map();                        // clientId -> { windowStart, count }
  }

  updateConfig(config) {
    this.limit = config.limit || this.limit;
    this.windowSize = config.windowSize || this.windowSize;
    this.reset();
  }

  reset() {
    this.clients.clear();
  }

  tryConsume(clientId, cost, timestamp) {
    // Current window boundary
    const windowStart = Math.floor(timestamp / this.windowSize) * this.windowSize;
    
    if (!this.clients.has(clientId)) {
      this.clients.set(clientId, {
        windowStart: windowStart,
        count: 0
      });
    }

    const client = this.clients.get(clientId);

    // If window start has changed, reset count
    if (client.windowStart !== windowStart) {
      client.windowStart = windowStart;
      client.count = 0;
    }

    let allowed = false;
    
    if (client.count + cost <= this.limit) {
      client.count += cost;
      allowed = true;
    }

    const nextWindowStart = windowStart + this.windowSize;
    const resetSeconds = Math.max(0, Math.ceil((nextWindowStart - timestamp) / 1000));

    return {
      allowed,
      remaining: Math.max(0, this.limit - client.count),
      limit: this.limit,
      resetSeconds,
      retryAfterSeconds: allowed ? 0 : resetSeconds,
      meta: {
        windowStart,
        countBefore: client.count - (allowed ? cost : 0),
        countAfter: client.count,
        windowSize: this.windowSize
      }
    };
  }
}

// Sliding Window Log Algorithm
class SlidingWindowLogLimiter {
  constructor(config = {}) {
    this.limit = config.limit || 10;                // Max requests per window
    this.windowSize = config.windowSize || 10000;    // Window size in ms
    this.clients = new Map();                        // clientId -> [timestamps]
  }

  updateConfig(config) {
    this.limit = config.limit || this.limit;
    this.windowSize = config.windowSize || this.windowSize;
    this.reset();
  }

  reset() {
    this.clients.clear();
  }

  tryConsume(clientId, cost, timestamp) {
    if (!this.clients.has(clientId)) {
      this.clients.set(clientId, []);
    }

    const log = this.clients.get(clientId);
    const cutoffTime = timestamp - this.windowSize;

    // Filter out old timestamps
    // We modify the array in-place or assign back
    const freshLog = log.filter(t => t > cutoffTime);
    
    let allowed = false;
    let newLog = [...freshLog];

    if (freshLog.length + cost <= this.limit) {
      for (let i = 0; i < cost; i++) {
        newLog.push(timestamp);
      }
      allowed = true;
      // update map
      this.clients.set(clientId, newLog);
    } else {
      this.clients.set(clientId, freshLog);
    }

    // Next request can clear out the oldest log in the window
    const oldestTimestamp = newLog.length > 0 ? newLog[0] : timestamp;
    const timeToExpiry = oldestTimestamp - cutoffTime;
    const resetSeconds = Math.max(0, Math.ceil(timeToExpiry / 1000));

    // If blocked, we need to know when we have enough capacity
    // If limit is 10, cost is 1, we need 1 free slot, which is when the 1st log expires.
    // If cost is larger, we'd need multiple logs to expire.
    let retryAfterSeconds = 0;
    if (!allowed) {
      const requiredExpiredIndex = Math.min(newLog.length - 1, cost - 1);
      if (requiredExpiredIndex >= 0 && requiredExpiredIndex < newLog.length) {
        const requiredExpiredTimestamp = newLog[requiredExpiredIndex];
        const expiryTime = requiredExpiredTimestamp + this.windowSize;
        retryAfterSeconds = Math.max(0, Math.ceil((expiryTime - timestamp) / 1000));
      } else {
        retryAfterSeconds = Math.max(0, Math.ceil(this.windowSize / 1000));
      }
    }

    return {
      allowed,
      remaining: Math.max(0, this.limit - newLog.length),
      limit: this.limit,
      resetSeconds: Math.ceil(this.windowSize / 1000), // Standard reset is the window size
      retryAfterSeconds,
      meta: {
        logBefore: freshLog,
        logAfter: newLog,
        windowSize: this.windowSize
      }
    };
  }
}

// Sliding Window Counter Algorithm
class SlidingWindowCounterLimiter {
  constructor(config = {}) {
    this.limit = config.limit || 10;                // Max requests per window
    this.windowSize = config.windowSize || 10000;    // Window size in ms
    this.clients = new Map();                        // clientId -> { currentWindowStart, currentCount, prevCount }
  }

  updateConfig(config) {
    this.limit = config.limit || this.limit;
    this.windowSize = config.windowSize || this.windowSize;
    this.reset();
  }

  reset() {
    this.clients.clear();
  }

  tryConsume(clientId, cost, timestamp) {
    const currentWindowStart = Math.floor(timestamp / this.windowSize) * this.windowSize;

    if (!this.clients.has(clientId)) {
      this.clients.set(clientId, {
        currentWindowStart,
        currentCount: 0,
        prevCount: 0
      });
    }

    const client = this.clients.get(clientId);

    // Roll windows forward if needed
    if (client.currentWindowStart !== currentWindowStart) {
      if (currentWindowStart - client.currentWindowStart === this.windowSize) {
        // Just next window, shift count
        client.prevCount = client.currentCount;
      } else {
        // Farther window, clear prevCount
        client.prevCount = 0;
      }
      client.currentCount = 0;
      client.currentWindowStart = currentWindowStart;
    }

    // Weight of current window based on elapsed time in current window
    const timePassedInCurrentWindow = timestamp - currentWindowStart;
    const currentWindowWeight = timePassedInCurrentWindow / this.windowSize;
    const prevWindowWeight = 1 - currentWindowWeight;

    // Estimate current requests
    const estimatedCount = Math.floor(client.prevCount * prevWindowWeight + client.currentCount);
    
    let allowed = false;
    if (estimatedCount + cost <= this.limit) {
      client.currentCount += cost;
      allowed = true;
    }

    const nextWindowStart = currentWindowStart + this.windowSize;
    const resetSeconds = Math.max(0, Math.ceil((nextWindowStart - timestamp) / 1000));

    // Remaining capacity estimates
    const finalCount = estimatedCount + (allowed ? cost : 0);
    const remaining = Math.max(0, this.limit - finalCount);

    return {
      allowed,
      remaining,
      limit: this.limit,
      resetSeconds,
      retryAfterSeconds: allowed ? 0 : resetSeconds,
      meta: {
        currentWindowStart,
        currentCount: client.currentCount,
        prevCount: client.prevCount,
        currentWeight: currentWindowWeight,
        estimatedCount,
        windowSize: this.windowSize
      }
    };
  }
}

// Attach to window namespace for browser access
window.Algorithms = {
  TokenBucket: TokenBucketLimiter,
  LeakyBucket: LeakyBucketLimiter,
  FixedWindow: FixedWindowLimiter,
  SlidingWindowLog: SlidingWindowLogLimiter,
  SlidingWindowCounter: SlidingWindowCounterLimiter
};
