(async()=>{
 const user=await currentUser();if(!requireLogin(user))return;
 const form=el("profileForm"), status=el("status");
 try{
  const p=await api("/members/"+user.member_id);const x=p.profile;
  for(const [k,v] of Object.entries(x)){const f=form.elements[k];if(f){if(f.type==="checkbox")f.checked=String(v).toUpperCase()==="TRUE";else f.value=v||""}}
 }catch(e){status.textContent=e.message}
 form.onsubmit=async e=>{
  e.preventDefault();const data=Object.fromEntries(new FormData(form).entries());
  data.show_email=form.elements.show_email.checked?"TRUE":"FALSE";data.show_mobile=form.elements.show_mobile.checked?"TRUE":"FALSE";
  status.textContent="Saving…";
  try{await api("/members/me",{method:"PUT",body:JSON.stringify(data)});status.textContent="Profile saved."}catch(err){status.textContent=err.message}
 };
})();
