export const environment = {
  production: false,
  // apiUrl: 'https://storyshelf-api-7eru.onrender.com/api/v1',
  apiUrl: 'http://localhost:3000/api/v1',
  uploadsUrl: '/uploads',
  stripePublishableKey: '',
  tokenRefreshSkewMs: 60_000,
  notificationPollMs: 60_000,
  otpResendCooldownSec: 60,
  maxUploadSizeMb: 50,
};
