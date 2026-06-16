class WindowStats {
  constructor(config) {
    this.config = config;
  }

  async collect() {
    return {
      active_window: '',
    };
  }
}

module.exports = WindowStats;
