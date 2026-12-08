export const environment = {
  production: true,
  // apiUrl: 'https://storyshelf-api-7eru.onrender.com/api/v1',
  apiUrl: 'http://localhost:3000/api/v1',
  uploadsUrl: 'http://localhost:3000/uploads',
  stripePublishableKey: '',
  tokenRefreshSkewMs: 60_000,
  notificationPollMs: 60_000,
  otpResendCooldownSec: 60,
  maxUploadSizeMb: 50,
};
