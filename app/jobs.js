(async()=>{const user=await currentUser();if(!requireLogin(user))return;const out=el("items"),status=el("status");
async function load(){const d=await api("/jobs");out.innerHTML=d.items.map(x=>`<div class="item"><b>${esc(x.title)}</b><br>${esc(x.location)} · ${esc(x.employment_type)} · ${esc(x.salary_range)}<p>${esc(x.description)}</p><button data-id="${esc(x.job_id)}">Apply</button></div>`).join("")||"No approved jobs yet.";
out.querySelectorAll("button[data-id]").forEach(b=>b.onclick=async()=>{try{await api("/jobs/"+b.dataset.id+"/apply",{method:"POST",body:"{}"});status.textContent="Application submitted."}catch(e){status.textContent=e.message}})}
el("form").onsubmit=async e=>{e.preventDefault();try{await api("/jobs",{method:"POST",body:JSON.stringify(Object.fromEntries(new FormData(e.target).entries()))});status.textContent="Job submitted for admin approval.";e.target.reset()}catch(err){status.textContent=err.message}};
try{await load()}catch(e){out.textContent=e.message}
})();
