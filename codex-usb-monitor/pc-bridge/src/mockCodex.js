class MockCodex {
  constructor(config) {
    this.config = config;
    this._seed = Date.now();
    this._counter = 0;
  }

  _seededRandom(min, max) {
    const seed = (this._seed + this._counter++) % 2147483647;
    const x = Math.sin(seed) * 10000;
    const rand = x - Math.floor(x);
    return Math.floor(rand * (max - min + 1)) + min;
  }

  _pick(arr) {
    return arr[this._seededRandom(0, arr.length - 1)];
  }

  getMockState() {
    const primaryBase = Math.floor((Date.now() / 15000) % 100);
    const weeklyBase = Math.floor((Date.now() / 60000) % 100);
    const primaryUsed = Math.min(100, Math.max(0, primaryBase + this._seededRandom(-5, 5)));
    const secondaryUsed = Math.min(100, Math.max(0, weeklyBase + this._seededRandom(-2, 2)));

    const resetHours = 16 + this._seededRandom(0, 2);
    const resetMinutes = this._seededRandom(0, 59);
    const resetTime = `${String(resetHours).padStart(2, '0')}:${String(resetMinutes).padStart(2, '0')}`;

    const secResetMonth = 5;
    const secResetDay = 12;
    const secResetHour = this._seededRandom(8, 10);
    const secResetMinute = this._seededRandom(0, 59);
    const secResetTime = `${String(secResetMonth).padStart(2, '0')}/${String(secResetDay).padStart(2, '0')} - ${String(secResetHour).padStart(2, '0')}:${String(secResetMinute).padStart(2, '0')}`;

    const credits = this._seededRandom(0, 100);
    const plan = this._pick(['plus', 'pro', 'free']);
    const rateLimit = this._pick(['OK', 'WARNING', 'LIMITED']);

    return {
      primary_used_percent: primaryUsed,
      primary_remaining_percent: 100 - primaryUsed,
      primary_reset_time: resetTime,
      secondary_used_percent: secondaryUsed,
      secondary_remaining_percent: 100 - secondaryUsed,
      secondary_reset_time: secResetTime,
      credits_balance: credits,
      plan: plan,
      rate_limit_reached_type: rateLimit,
      availability: 'online',
      last_update_time: new Date().toISOString(),
    };
  }

  resetSeed(seed) {
    this._seed = seed || Date.now();
    this._counter = 0;
  }
}

module.exports = MockCodex;
