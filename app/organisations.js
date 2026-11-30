(async()=>{const user=await currentUser();if(!requireLogin(user))return;const out=el("items"),status=el("status");
async function load(){const d=await api("/organisations");out.innerHTML=d.items.map(x=>`<div class="item"><b>${esc(x.name)}</b> <span class="pill">Verified</span><br>${esc(x.type)} · ${esc(x.location)}<p>${esc(x.description)}</p></div>`).join("")||"No approved organisations listed yet."}
el("form").onsubmit=async e=>{e.preventDefault();const b=Object.fromEntries(new FormData(e.target).entries());try{await api("/organisations",{method:"POST",body:JSON.stringify(b)});status.textContent="Submitted. It will appear after admin approval.";e.target.reset()}catch(err){status.textContent=err.message}};
try{await load()}catch(e){out.textContent=e.message}
})();
