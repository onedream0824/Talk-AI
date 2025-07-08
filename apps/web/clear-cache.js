// Quick cache clearing script for development
// Run this in browser console or as a bookmarklet

console.log('🧹 Clearing all browser cache and storage...');

// Clear localStorage
if (typeof Storage !== 'undefined' && localStorage) {
  const localKeys = Object.keys(localStorage);
  console.log('📦 localStorage keys:', localKeys);
  localStorage.clear();
  console.log('✅ localStorage cleared');
}

// Clear sessionStorage
if (typeof Storage !== 'undefined' && sessionStorage) {
  const sessionKeys = Object.keys(sessionStorage);
  console.log('🗂️ sessionStorage keys:', sessionKeys);
  sessionStorage.clear();
  console.log('✅ sessionStorage cleared');
}

// Clear cookies
document.cookie.split(";").forEach(function(c) { 
  document.cookie = c.replace(/^ +/, "").replace(/=.*/, "=;expires=" + new Date().toUTCString() + ";path=/"); 
});
console.log('✅ Cookies cleared');

// Clear IndexedDB (Supabase uses this)
if ('indexedDB' in window) {
  indexedDB.databases().then(databases => {
    databases.forEach(db => {
      if (db.name && db.name.includes('supabase')) {
        console.log('🗄️ Clearing IndexedDB:', db.name);
        indexedDB.deleteDatabase(db.name);
      }
    });
  }).catch(e => console.log('IndexedDB clear error:', e));
}

console.log('🎉 Cache clearing complete! Reload the page to start fresh.');
console.log('💡 To reload automatically, run: location.reload()');
