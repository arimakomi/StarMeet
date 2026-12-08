// ==============================================================================
// StarMeet Runtime Config Overrides (Jitsi Meet)
// Dynamically binds BOSH & WebSocket to active browser origin (IP or Domain)
// Preserves userInfo.displayName & config.subject synced from StarMeet Panel
// ==============================================================================
config.defaultLanguage = 'fa';
config.prejoinConfig = {
  enabled: true,
  hideDisplayName: false,
};
if (!config.subject) {
  config.subject = 'StarMeet';
}
if (typeof window !== 'undefined' && window.location) {
  var _smOrigin = window.location.origin;
  var _smWsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  config.bosh = _smOrigin + '/http-bind';
  config.websocket = _smWsProto + '//' + window.location.host + '/xmpp-websocket';
}
config.p2p = {
  enabled: true,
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
config.analytics = {
  disabled: true,
};
