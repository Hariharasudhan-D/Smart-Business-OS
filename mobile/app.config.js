// Only these Android builds share the same native dependencies. Normal builds
// retain the runtime policy from app.json.
module.exports = ({ config }) => {
  const target = process.env.SHOP_UPDATE_RUNTIME;
  if (!target) return config;
  if (!['1.1.0', '1.1.1', '1.1.2'].includes(target) || config.version !== '1.1.2') {
    throw new Error('Verify native compatibility before targeting another Android runtime.');
  }
  return { ...config, runtimeVersion: target };
};
