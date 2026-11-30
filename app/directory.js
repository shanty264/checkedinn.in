(async()=>{const u=await currentUser();if(!requireLogin(u))return;const out=el("results");
async function load(){out.textContent="Loading…";try{const d=await api("/members?q="+encodeURIComponent(el("q").value));out.innerHTML=d.items.map(m=>`<div class="item"><b>${esc(m.full_name||"Hospitality professional")}</b><br>${esc(m.headline||m.designation||m.category)}<br><span class="muted">${esc(m.location)} · ${esc(m.skills)}</span></div>`).join("")||"No members found."}catch(e){out.textContent=e.message}}
el("search").onclick=load;load()})();
