const emailInput=el("email"), otpInput=el("otp"), msg=el("authMessage");
let loginEmail="";
async function refresh(){
 try{
  const user=await currentUser();
  if(user){el("loginPanel").classList.add("hidden");el("appPanel").classList.remove("hidden");el("welcome").textContent=`Welcome${user.full_name?" "+user.full_name:""} — ${user.email}`;el("adminCard").classList.toggle("hidden",user.role!=="admin")}
 }catch(e){msg.textContent=e.message}
}
el("sendOtp").onclick=async()=>{
 loginEmail=emailInput.value.trim().toLowerCase();msg.textContent="Sending code…";
 try{const d=await api("/auth/request-otp",{method:"POST",body:JSON.stringify({email:loginEmail})});el("emailStep").classList.add("hidden");el("otpStep").classList.remove("hidden");msg.textContent=d.message}
 catch(e){msg.textContent=e.message}
};
el("verifyOtp").onclick=async()=>{
 msg.textContent="Verifying…";
 try{await api("/auth/verify-otp",{method:"POST",body:JSON.stringify({email:loginEmail,otp:otpInput.value.trim()})});await refresh()}
 catch(e){msg.textContent=e.message}
};
el("backEmail").onclick=()=>{el("otpStep").classList.add("hidden");el("emailStep").classList.remove("hidden");msg.textContent=""};
refresh();
