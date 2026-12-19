/* Applies the saved appearance before first paint, and points the browser bar color at it.
   Key: "theme" = "system" | "light" | "dark"
   Also marks the page with the "js" class so the static no-JavaScript welcome in index.html stays hidden. */
(function(){document.documentElement.className+=" js";try{var t=JSON.parse(localStorage.getItem("theme"));if(t==="light"||t==="dark"){document.documentElement.setAttribute("data-theme",t);
var c=t==="dark"?"#070707":"#f4efe6";document.querySelectorAll('meta[name="theme-color"]').forEach(function(m){m.removeAttribute("media");m.setAttribute("content",c)})}}catch(e){}})();
