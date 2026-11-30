(async()=>{const user=await currentUser();if(!requireLogin(user))return;const out=el("items"),status=el("status");
async function load(){const d=await api("/events");out.innerHTML=d.items.map(x=>`<div class="item"><b>${esc(x.title)}</b><br>${esc(x.event_date)} · ${esc(x.venue)} · ${esc(x.location)}<p>${esc(x.description)}</p>${x.registration_url?`<a href="${esc(x.registration_url)}" target="_blank" rel="noopener">Registration details</a>`:""}</div>`).join("")||"No approved events yet."}
el("form").onsubmit=async e=>{e.preventDefault();try{await api("/events",{method:"POST",body:JSON.stringify(Object.fromEntries(new FormData(e.target).entries()))});status.textContent="Event submitted for admin approval.";e.target.reset()}catch(err){status.textContent=err.message}};
try{await load()}catch(e){out.textContent=e.message}
})();
