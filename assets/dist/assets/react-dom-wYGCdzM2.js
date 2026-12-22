import{c as d,n as m}from"./i18n-CU8Acr8r.js";const p="modulepreload",w=function(n,c){return new URL(n,c).href},v={},L=function(c,i,s){let f=Promise.resolve();if(i&&i.length>0){const o=document.getElementsByTagName("link"),e=document.querySelector("meta[property=csp-nonce]"),y=(e==null?void 0:e.nonce)||(e==null?void 0:e.getAttribute("nonce"));f=Promise.allSettled(i.map(t=>{if(t=w(t,s),t in v)return;v[t]=!0;const l=t.endsWith(".css"),k=l?'[rel="stylesheet"]':"";if(!!s)for(let a=o.length-1;a>=0;a--){const u=o[a];if(u.href===t&&(!l||u.rel==="stylesheet"))return}else if(document.querySelector(`link[href="${t}"]${k}`))return;const r=document.createElement("link");if(r.rel=l?"stylesheet":p,l||(r.as="script"),r.crossOrigin="",r.href=t,y&&r.setAttribute("nonce",y),document.head.appendChild(r),l)return new Promise((a,u)=>{r.addEventListener("load",a),r.addEventListener("error",()=>u(new Error(`Unable to preload CSS for ${t}`)))})}))}function h(o){const e=new Event("vite:preloadError",{cancelable:!0});if(e.payload=o,window.dispatchEvent(e),!e.defaultPrevented)throw o}return f.then(o=>{for(const e of o||[])e.status==="rejected"&&h(e.reason);return c().catch(h)})};/**
 * @license lucide-react v0.556.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const E=[["circle",{cx:"12",cy:"12",r:"10",key:"1mglay"}],["line",{x1:"12",x2:"12",y1:"8",y2:"12",key:"1pkeuh"}],["line",{x1:"12",x2:"12.01",y1:"16",y2:"16",key:"4dfq90"}]],R=d("circle-alert",E);/**
 * @license lucide-react v0.556.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const P=[["path",{d:"M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8",key:"v9h5vc"}],["path",{d:"M21 3v5h-5",key:"1q7to0"}],["path",{d:"M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16",key:"3uifl3"}],["path",{d:"M8 16H3v5",key:"1cv678"}]],C=d("refresh-cw",P);/**
 * @license lucide-react v0.556.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const _=[["path",{d:"M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2",key:"975kel"}],["circle",{cx:"12",cy:"7",r:"4",key:"17ys0d"}]],S=d("user",_);function b(n,c,i){const s=m();if(s&&typeof s.createPortal=="function")return s.createPortal(n,c,i);throw new Error("[DracoDesk] wp.element.createPortal() is unavailable in this WordPress version.")}(()=>{const n=m();return n?n.version:void 0})();export{R as C,C as R,S as U,L as _,b as c};
