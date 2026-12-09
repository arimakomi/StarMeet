// ==============================================================================
// StarMeet Runtime Config Overrides (Jitsi Meet)
// Dynamically binds BOSH & WebSocket to active browser origin & optional subpath proxy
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
  var _smProxyPath = '/meet';
  var _smBasePath = (_smProxyPath && (window.location.pathname === _smProxyPath || window.location.pathname.indexOf(_smProxyPath + '/') === 0)) ? _smProxyPath : '';
  config.bosh = _smOrigin + _smBasePath + '/http-bind';
  config.websocket = _smWsProto + '//' + window.location.host + _smBasePath + '/xmpp-websocket';
  config.websocketKeepAliveUrl = _smOrigin + _smBasePath + '/_unlock';
}
config.p2p = {
  enabled: true,
};
config.disableDeepLinking = true;
config.disableThirdPartyRequests = false;
config.gravatar = { disabled: true };
config.enableWelcomePage = false;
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
config.hideConferenceTimer = false;
config.conferenceInfo = {
  alwaysVisible: ['recording'],
  autoHide: ['subject', 'conference-timer'],
};
config.analytics = {
  disabled: true,
};
