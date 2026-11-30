(async()=>{const user=await currentUser();if(!requireLogin(user))return;if(user.role!=="admin"){el("pending").textContent="Administrator access required.";return}
const counts=el("counts"),pending=el("pending"),status=el("status");
async function load(){
 const d=await api("/admin/dashboard");counts.innerHTML=Object.entries(d.counts).map(([k,v])=>`<div class="card"><b>${esc(k)}</b><h2>${v}</h2></div>`).join("");
 const p=await api("/admin/pending");let html="";
 for(const [type,rows] of [["organisation",p.organisations],["job",p.jobs],["event",p.events]]){
  rows.forEach(r=>{const id=r.organisation_id||r.job_id||r.event_id;html+=`<div class="item"><b>${esc(r.name||r.title)}</b> <span class="pill">${type}</span><br><button data-type="${type}" data-id="${id}" data-approve="true">Approve</button> <button class="secondary" data-type="${type}" data-id="${id}" data-approve="false">Reject</button></div>`})
 }
 pending.innerHTML=html||"No pending submissions.";
 pending.querySelectorAll("button").forEach(b=>b.onclick=async()=>{try{await api("/admin/approve",{method:"POST",body:JSON.stringify({type:b.dataset.type,id:b.dataset.id,approve:b.dataset.approve==="true"})});status.textContent="Updated.";load()}catch(e){status.textContent=e.message}});
}
try{await load()}catch(e){status.textContent=e.message}
})();
