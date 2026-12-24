/* Saving on this device only (localStorage). Fails quietly if storage is unavailable. */
(function (root) {
  'use strict';
  var PREFIX = 'mafia-pass-and-play.';
  root.MafiaStore = {
    load: function (key) {
      try {
        var raw = localStorage.getItem(PREFIX + key);
        return raw ? JSON.parse(raw) : null;
      } catch (e) { return null; }
    },
    save: function (key, value) {
      try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch (e) { /* ignore */ }
    },
    remove: function (key) {
      try { localStorage.removeItem(PREFIX + key); } catch (e) { /* ignore */ }
    }
  };
})(window);
