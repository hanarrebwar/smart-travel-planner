// Netlify Scheduled Function (free): runs the reminder/alert scheduler once a day (see netlify.toml).
const setup = require('../../database/setup');
const scheduler = require('../../server/services/notificationScheduler');

exports.handler = async (event, context) => {
  context.callbackWaitsForEmptyEventLoop = false;
  await setup.prepare();
  const result = await scheduler.runOnce();
  console.log('Scheduler result:', JSON.stringify(result));
  return { statusCode: 200 };
};
