// ==============================================================================
// StarMeet Runtime Config Overrides (Jitsi Meet)
// Repository: https://github.com/arimakomi/starmeet
// ==============================================================================
config.defaultLanguage = 'fa';
config.prejoinConfig = {
  enabled: true,
  hideDisplayName: false,
};
config.disableDeepLinking = true;
config.disableThirdPartyRequests = true;
config.enableWelcomePage = true;
config.enableClosePage = false;
config.resolution = 720;
config.constraints = {
  video: {
    height: { ideal: 720, max: 1080, min: 240 },
  },
};
config.lobby = {
  autoKnock: true,
  enableChat: true,
};
config.subject = 'StarMeet';
config.analytics = {
  disabled: true,
};
