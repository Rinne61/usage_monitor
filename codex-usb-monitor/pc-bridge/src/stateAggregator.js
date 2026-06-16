const moment = require('moment-timezone');

class StateAggregator {
  constructor(config, systemStats, windowStats, codexProvider, claudeProvider) {
    this.config = config;
    this.systemStats = systemStats;
    this.windowStats = windowStats;
    this.codexProvider = codexProvider;
    this.claudeProvider = claudeProvider;
  }

  async collectState() {
    const tz = moment.tz.guess(true) || 'UTC';

    const [codexData, claudeData, systemData, windowData] = await Promise.all([
      this.codexProvider.getState(),
      this.claudeProvider.getState(),
      this.systemStats.collect(),
      this.windowStats.collect(),
    ]);

    const state = {
      type: 'state',
      ts: moment().tz(tz).format(),
      codex: codexData,
      claude: claudeData,
      pc: {
        ...systemData,
        ...windowData,
      },
    };

    return state;
  }
}

module.exports = StateAggregator;
