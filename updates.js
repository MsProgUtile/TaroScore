/* Mise à jour du site/PWA : les parties restent dans tarot-state. */
(function(){
  'use strict';
  var version = document.querySelector('meta[name="app-version"]').content;
  var status = document.getElementById('updateStatus');
  var pending = null, checking = false, applying = false;
  function safeToReload(){
    var home = document.getElementById('vHome');
    var panel = document.getElementById('removePanel');
    return !document.hidden && !home.classList.contains('hidden') &&
      panel.classList.contains('hidden') &&
      !/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '');
  }
  function apply(){
    if (!pending || applying || !safeToReload()) return;
    applying = true;
    status.textContent = 'Installation de la mise à jour…';
    var url = new URL(location.href);
    url.searchParams.set('v', pending);
    location.replace(url.href);
  }
  async function check(){
    if (checking || applying || document.hidden || !navigator.onLine || !/^https?:$/.test(location.protocol)) return;
    checking = true;
    try {
      var response = await fetch(new URL('version.json', location.href), {cache:'no-store'});
      if (!response.ok) throw new Error('version');
      var info = await response.json();
      if (typeof info.version !== 'string' || info.version === version) {
        status.textContent = 'Application à jour';
        return;
      }
      // Ne pas recharger sur un manifeste publié avant la page.
      var page = await fetch(new URL('index.html', location.href), {cache:'no-store'});
      if (!page.ok || !(await page.text()).includes('name="app-version" content="'+info.version+'"')) return;
      // Évite une boucle si un ancien cache intermédiaire sert encore la page.
      var key = 'tarot-update-attempt';
      if (sessionStorage.getItem(key) === info.version) {
        status.textContent = 'Mise à jour disponible au prochain lancement';
        return;
      }
      pending = info.version;
      status.textContent = 'Mise à jour prête · application après la saisie';
      if (safeToReload()) { sessionStorage.setItem(key, pending); apply(); }
    } catch (e) {
      status.textContent = navigator.onLine ? 'Nouvelle vérification automatique plus tard' : 'Hors connexion';
    } finally { checking = false; }
  }
  function resume(){
    if (pending && safeToReload()) {
      try { sessionStorage.setItem('tarot-update-attempt', pending); } catch(e) {}
      apply();
    }
  }
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register('./sw.js', {updateViaCache:'none'}).then(function(reg){
      function updateWorker(){reg.update().catch(function(){});}
      setInterval(updateWorker, 60000);
      window.addEventListener('online', updateWorker);
      document.addEventListener('visibilitychange', function(){if(!document.hidden) updateWorker();});
    }).catch(function(){});
  }
  check();
  setInterval(check, 60000);
  window.addEventListener('online', check);
  document.addEventListener('visibilitychange', function(){if(!document.hidden) check();});
  window.addEventListener('focus', check);
  window.addEventListener('tarot-viewchange', function(){setTimeout(resume, 0);});
  document.addEventListener('focusout', function(){setTimeout(resume, 0);});
})();
