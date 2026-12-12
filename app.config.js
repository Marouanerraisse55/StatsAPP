// Static web hosting under a sub-path (GitHub Pages: https://tahirelgamrani.github.io/StatsAPP/).
// EXPO_BASE_URL is only set by the deploy build; local `npm run web` stays at the root.
module.exports = ({ config }) => ({
  ...config,
  experiments: { ...config.experiments, ...(process.env.EXPO_BASE_URL ? { baseUrl: process.env.EXPO_BASE_URL } : {}) },
});
