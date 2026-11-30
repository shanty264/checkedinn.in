const API=window.CHECKEDINN_CONFIG.API_BASE;
async function api(path,options={}) {
  const res=await fetch(API+path,{credentials:"include",...options,headers:{"content-type":"application/json",...(options.headers||{})}});
  const data=await res.json().catch(()=>({error:"Invalid server response"}));
  if(!res.ok) throw new Error(data.error||"Request failed");
  return data;
}
function el(id){return document.getElementById(id)}
function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
async function currentUser(){const d=await api("/auth/me");return d.authenticated?d.member:null}
function requireLogin(user){if(!user){location.href="index.html";return false}return true}
async function logout(){await api("/auth/logout",{method:"POST",body:"{}"});location.href="index.html"}
document.addEventListener("click",e=>{if(e.target.id==="logoutLink"){e.preventDefault();logout().catch(()=>location.href="index.html")}})
