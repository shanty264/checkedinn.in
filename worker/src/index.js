const TABLES = {
  Members: ["member_id","email","full_name","mobile","category","location","status","created_at","updated_at"],
  Profiles: ["member_id","headline","designation","organisation_id","experience_years","education","skills","bio","photo_url","visibility","show_email","show_mobile","updated_at"],
  Organisations: ["organisation_id","name","type","website","location","description","logo_url","contact_email","status","created_at","updated_at"],
  Jobs: ["job_id","organisation_id","title","location","employment_type","description","salary_range","status","posted_at","created_at"],
  Applications: ["application_id","job_id","member_id","cover_note","status","applied_at"],
  Events: ["event_id","organisation_id","title","event_type","venue","location","event_date","description","registration_url","status","created_at"],
  Roles: ["member_id","role","assigned_at","assigned_by"],
  AuditLogs: ["log_id","actor_id","action","record_type","record_id","timestamp","metadata"]
};

const json = (data, status=200, headers={}) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type":"application/json; charset=utf-8", ...headers } });

function corsHeaders(env) {
  return {
    "access-control-allow-origin": env.APP_ORIGIN,
    "access-control-allow-methods": "GET,POST,PUT,OPTIONS",
    "access-control-allow-headers": "content-type",
    "access-control-allow-credentials": "true",
    "vary": "Origin"
  };
}
function withCors(response, env) {
  const h = new Headers(response.headers);
  for (const [k,v] of Object.entries(corsHeaders(env))) h.set(k,v);
  return new Response(response.body, {status:response.status, headers:h});
}
function uid(prefix="id") {
  return `${prefix}_${crypto.randomUUID()}`;
}
function now() { return new Date().toISOString(); }
function cleanEmail(v) { return String(v || "").trim().toLowerCase(); }
function safeEqual(a,b) {
  if (!a || !b || a.length !== b.length) return false;
  let out = 0; for (let i=0;i<a.length;i++) out |= a.charCodeAt(i)^b.charCodeAt(i);
  return out === 0;
}
async function sha256(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(x=>x.toString(16).padStart(2,"0")).join("");
}
function b64url(bytes) {
  let s = ""; for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
}
function base64ToBytes(s) {
  const bin = atob(s.replace(/-/g,"+").replace(/_/g,"/"));
  return Uint8Array.from(bin, c=>c.charCodeAt(0));
}
async function signHmac(value, secret) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), {name:"HMAC",hash:"SHA-256"}, false, ["sign"]);
  return b64url(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value)));
}
function cookieValue(request, name) {
  const cookies = request.headers.get("cookie") || "";
  const match = cookies.split(";").map(x=>x.trim()).find(x=>x.startsWith(name+"="));
  return match ? decodeURIComponent(match.slice(name.length+1)) : "";
}
function cookieHeader(name,value,maxAge,secure=true) {
  return `${name}=${encodeURIComponent(value)}; HttpOnly; Secure; SameSite=None; Path=/; Max-Age=${maxAge}`;
}
async function readBody(request) {
  try { return await request.json(); } catch { return {}; }
}

async function googleAccessToken(env) {
  const privatePem = String(env.GOOGLE_PRIVATE_KEY || "").replace(/\\n/g,"\n");
  if (!privatePem || !env.GOOGLE_SERVICE_ACCOUNT_EMAIL) throw new Error("Google service account credentials are not configured");
  const pem = privatePem.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g,"");
  const keyBytes = Uint8Array.from(atob(pem), c=>c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", keyBytes, {name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"}, false, ["sign"]);
  const enc = obj => btoa(JSON.stringify(obj)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
  const iat = Math.floor(Date.now()/1000);
  const header = enc({alg:"RS256",typ:"JWT"});
  const claim = enc({iss:env.GOOGLE_SERVICE_ACCOUNT_EMAIL,scope:"https://www.googleapis.com/auth/spreadsheets",aud:"https://oauth2.googleapis.com/token",iat,exp:iat+3600});
  const unsigned = `${header}.${claim}`;
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned));
  const assertion = `${unsigned}.${b64url(sig)}`;
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method:"POST", headers:{"content-type":"application/x-www-form-urlencoded"},
    body:new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion})
  });
  const tokenData = await tokenRes.json();
  if (!tokenRes.ok) throw new Error("Google token exchange failed: "+(tokenData.error_description || tokenData.error || tokenRes.status));
  return tokenData.access_token;
}
async function sheetsRequest(env, range, method="GET", values=null) {
  const token = await googleAccessToken(env);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${env.GOOGLE_SHEET_ID}/values/${encodeURIComponent(range)}`;
  const opts = {method,headers:{authorization:`Bearer ${token}`,"content-type":"application/json"}};
  if (values) { opts.body = JSON.stringify({values,valueInputOption:"USER_ENTERED"}); }
  const res = await fetch(method==="PUT" ? `${url}?valueInputOption=USER_ENTERED` : url, opts);
  const data = await res.json();
  if (!res.ok) throw new Error("Sheets API error: "+JSON.stringify(data));
  return data;
}
async function getRows(env, tab) {
  const data = await sheetsRequest(env, `${tab}!A:Z`);
  const values = data.values || [];
  if (!values.length) return [];
  const headers = values[0];
  return values.slice(1).filter(row=>row.some(v=>v!=="")).map(row=>Object.fromEntries(headers.map((h,i)=>[h,row[i] ?? ""])));
}
async function appendRow(env, tab, record) {
  const headers = TABLES[tab];
  if (!headers) throw new Error("Unknown table");
  const values = headers.map(h => record[h] ?? "");
  const token = await googleAccessToken(env);
  const range = `${tab}!A:${String.fromCharCode(64+headers.length)}`;
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${env.GOOGLE_SHEET_ID}/values/${encodeURIComponent(range)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`;
  const res = await fetch(url,{method:"POST",headers:{authorization:`Bearer ${token}`,"content-type":"application/json"},body:JSON.stringify({values:[values]})});
  const data = await res.json();
  if (!res.ok) throw new Error("Sheets append failed: "+JSON.stringify(data));
  return data;
}
async function replaceRow(env, tab, idHeader, idValue, record) {
  const rows = await getRows(env,tab);
  const index = rows.findIndex(r=>String(r[idHeader])===String(idValue));
  if (index < 0) return false;
  const headers = TABLES[tab];
  const rowNumber = index + 2;
  const token = await googleAccessToken(env);
  const lastCol = String.fromCharCode(64+headers.length);
  const range = `${tab}!A${rowNumber}:${lastCol}${rowNumber}`;
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${env.GOOGLE_SHEET_ID}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`;
  const res = await fetch(url,{method:"PUT",headers:{authorization:`Bearer ${token}`,"content-type":"application/json"},body:JSON.stringify({values:[headers.map(h=>record[h] ?? "")]})});
  if (!res.ok) throw new Error("Sheets update failed: "+await res.text());
  return true;
}
async function audit(env, actor, action, type, id, metadata={}) {
  await appendRow(env,"AuditLogs",{log_id:uid("log"),actor_id:actor||"system",action,record_type:type,record_id:id,timestamp:now(),metadata:JSON.stringify(metadata)});
}
async function sendOtpEmail(env,email,otp) {
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) throw new Error("Email provider is not configured");
  const res = await fetch("https://api.resend.com/emails",{
    method:"POST",
    headers:{authorization:`Bearer ${env.RESEND_API_KEY}`,"content-type":"application/json"},
    body:JSON.stringify({from:env.EMAIL_FROM,to:[email],subject:"Your CheckedInn verification code",html:`<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto"><h2>Welcome to CheckedInn</h2><p>Your verification code is:</p><p style="font-size:30px;font-weight:bold;letter-spacing:8px">${otp}</p><p>This code expires in 10 minutes. If you did not request it, you can ignore this email.</p></div>`})
  });
  if (!res.ok) throw new Error("Email delivery failed: "+await res.text());
}
async function getSession(request,env) {
  const raw = cookieValue(request,"ci_session");
  if (!raw || !env.SESSION_SECRET) return null;
  const [id,sig] = raw.split(".");
  if (!id || !sig) return null;
  const expected = await signHmac(id,env.SESSION_SECRET);
  if (!safeEqual(sig,expected)) return null;
  const value = await env.CHECKEDINN_AUTH.get(`session:${id}`,"json");
  if (!value || value.expires < Date.now()) return null;
  return value;
}
function requireMember(session) { return !!session; }
function requireAdmin(session) { return !!session && session.role==="admin"; }

async function route(request,env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/,"") || "/";
  const method = request.method;
  if (method==="OPTIONS") return new Response(null,{status:204,headers:corsHeaders(env)});
  if (method==="GET" && path==="/health") return json({ok:true,service:"checkedinn-api",time:now()});
	if (method==="GET" && path==="/health/database") {
  try {
    const members = await getRows(env,"Members");
    return json({
      ok:true,
      service:"checkedinn-api",
      database:"connected",
      table:"Members",
      rows:members.length,
      time:now()
    });
  } catch (err) {
    console.error("Database health check failed:",err);
    return json({
      ok:false,
      service:"checkedinn-api",
      database:"error",
      message:env.ENVIRONMENT==="development"
        ? String(err.message)
        : "Database connection failed"
    },500);
  }
}
  if (method==="POST" && path==="/auth/request-otp") {
    const body=await readBody(request), email=cleanEmail(body.email);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({error:"Enter a valid email address"},400);
    const throttleKey=`otp-rate:${email}`;
    const attempts=Number(await env.CHECKEDINN_AUTH.get(throttleKey)||"0");
    if (attempts>=5) return json({error:"Too many requests. Try again later."},429);
    const otp=String(crypto.getRandomValues(new Uint32Array(1))[0]%1000000).padStart(6,"0");
    const otpHash=await sha256(`${email}:${otp}:${env.SESSION_SECRET}`);
    await env.CHECKEDINN_AUTH.put(`otp:${email}`,JSON.stringify({hash:otpHash,expires:Date.now()+10*60*1000,attempts:0}),{expirationTtl:600});
    await env.CHECKEDINN_AUTH.put(throttleKey,String(attempts+1),{expirationTtl:3600});
    await sendOtpEmail(env,email,otp);
    return json({ok:true,message:"Verification code sent. It expires in 10 minutes."});
  }

  if (method==="POST" && path==="/auth/verify-otp") {
    const body=await readBody(request), email=cleanEmail(body.email), otp=String(body.otp||"").trim();
    const stored=await env.CHECKEDINN_AUTH.get(`otp:${email}`,"json");
    if (!stored || stored.expires<Date.now() || stored.attempts>=5) return json({error:"Code expired. Request a new one."},400);
    const supplied=await sha256(`${email}:${otp}:${env.SESSION_SECRET}`);
    if (!safeEqual(supplied,stored.hash)) {
      stored.attempts++;
      await env.CHECKEDINN_AUTH.put(`otp:${email}`,JSON.stringify(stored),{expirationTtl:Math.max(1,Math.floor((stored.expires-Date.now())/1000))});
      return json({error:"Incorrect verification code"},400);
    }
    await env.CHECKEDINN_AUTH.delete(`otp:${email}`);
    const members=await getRows(env,"Members");
    let member=members.find(m=>cleanEmail(m.email)===email);
    const isAdmin=email===cleanEmail(env.ADMIN_EMAIL);
    if (!member) {
      member={member_id:uid("mem"),email,full_name:"",mobile:"",category:"",location:"",status:"active",created_at:now(),updated_at:now()};
      await appendRow(env,"Members",member);
    }
    if (member.status==="suspended") return json({error:"This account is suspended. Contact CheckedInn support."},403);
    const roles=await getRows(env,"Roles");
    const role=isAdmin?"admin":((roles.find(r=>r.member_id===member.member_id)||{}).role||"member");
    const sessionId=crypto.randomUUID();
    const session={member_id:member.member_id,email,role,expires:Date.now()+7*24*60*60*1000};
    await env.CHECKEDINN_AUTH.put(`session:${sessionId}`,JSON.stringify(session),{expirationTtl:7*24*60*60});
    const sig=await signHmac(sessionId,env.SESSION_SECRET);
    return json({ok:true,member:{member_id:member.member_id,email,full_name:member.full_name,role}},200,{"set-cookie":cookieHeader("ci_session",`${sessionId}.${sig}`,7*24*60*60)});
  }

  const session=await getSession(request,env);
  if (method==="POST" && path==="/auth/logout") {
    const raw=cookieValue(request,"ci_session"); const id=raw.split(".")[0];
    if(id) await env.CHECKEDINN_AUTH.delete(`session:${id}`);
    return json({ok:true},200,{"set-cookie":cookieHeader("ci_session","",0)});
  }
  if (method==="GET" && path==="/auth/me") {
    if(!session) return json({authenticated:false});
    const member=(await getRows(env,"Members")).find(m=>m.member_id===session.member_id);
    return json({authenticated:true,member:{member_id:session.member_id,email:session.email,full_name:member?.full_name||"",role:session.role}});
  }

  if (method==="GET" && path==="/members") {
    if(!requireMember(session)) return json({error:"Login required"},401);
    const [members,profiles]=await Promise.all([getRows(env,"Members"),getRows(env,"Profiles")]);
    const q=(url.searchParams.get("q")||"").toLowerCase();
    const results=members.filter(m=>m.status==="active").map(m=>({...m,...(profiles.find(p=>p.member_id===m.member_id)||{})}))
      .filter(m=>m.visibility!=="private")
      .filter(m=>!q||[m.full_name,m.headline,m.designation,m.location,m.category,m.skills].join(" ").toLowerCase().includes(q))
      .slice(0,100).map(m=>({member_id:m.member_id,full_name:m.full_name,headline:m.headline,designation:m.designation,organisation_id:m.organisation_id,location:m.location,category:m.category,experience_years:m.experience_years,skills:m.skills,visibility:m.visibility}));
    return json({items:results});
  }
  if (method==="GET" && path.startsWith("/members/")) {
    const id=path.split("/")[2], members=await getRows(env,"Members"), m=members.find(x=>x.member_id===id && x.status==="active");
    if(!m) return json({error:"Profile not found"},404);
    const p=(await getRows(env,"Profiles")).find(x=>x.member_id===id)||{};
    const isOwner=session?.member_id===id;
    const isPrivate=p.visibility==="members"||p.visibility==="private";
    if(isPrivate && !session) return json({error:"Login required"},401);
    if(p.visibility==="private" && !isOwner && !requireAdmin(session)) return json({error:"Profile is private"},403);
    return json({profile:{member_id:m.member_id,full_name:m.full_name,category:m.category,location:m.location,headline:p.headline,designation:p.designation,organisation_id:p.organisation_id,experience_years:p.experience_years,education:p.education,skills:p.skills,bio:p.bio,email:(isOwner||requireAdmin(session)||p.show_email==="TRUE")?m.email:undefined,mobile:(isOwner||requireAdmin(session)||p.show_mobile==="TRUE")?m.mobile:undefined}});
  }
  if (method==="PUT" && path==="/members/me") {
    if(!session) return json({error:"Login required"},401);
    const body=await readBody(request);
    const members=await getRows(env,"Members"), member=members.find(m=>m.member_id===session.member_id);
    if(!member) return json({error:"Member not found"},404);
    const allowed=["full_name","mobile","category","location"];
    allowed.forEach(k=>{if(body[k]!==undefined) member[k]=String(body[k]).slice(0,500);});
    member.updated_at=now();
    await replaceRow(env,"Members","member_id",member.member_id,member);
    const profiles=await getRows(env,"Profiles");
    let p=profiles.find(x=>x.member_id===session.member_id)||{member_id:session.member_id};
    ["headline","designation","organisation_id","experience_years","education","skills","bio","photo_url","visibility","show_email","show_mobile"].forEach(k=>{if(body[k]!==undefined)p[k]=String(body[k]).slice(0,5000);});
    p.updated_at=now();
    if(profiles.some(x=>x.member_id===session.member_id)) await replaceRow(env,"Profiles","member_id",session.member_id,p);
    else await appendRow(env,"Profiles",p);
    await audit(env,session.member_id,"profile.update","member",session.member_id);
    return json({ok:true});
  }

  if (method==="GET" && path==="/organisations") {
    const items=(await getRows(env,"Organisations")).filter(x=>x.status==="approved").slice(0,100);
    return json({items});
  }
  if (method==="POST" && path==="/organisations") {
    if(!session) return json({error:"Login required"},401);
    const b=await readBody(request);
    if(!b.name) return json({error:"Organisation name is required"},400);
    const r={organisation_id:uid("org"),name:String(b.name).slice(0,200),type:String(b.type||"Other"),website:String(b.website||""),location:String(b.location||""),description:String(b.description||""),logo_url:"",contact_email:session.email,status:"pending",created_at:now(),updated_at:now()};
    await appendRow(env,"Organisations",r); await audit(env,session.member_id,"organisation.submit","organisation",r.organisation_id);
    return json({ok:true,organisation_id:r.organisation_id},201);
  }
  if (method==="GET" && path==="/jobs") {
    const items=(await getRows(env,"Jobs")).filter(x=>x.status==="approved").slice(0,100);
    return json({items});
  }
  if (method==="POST" && path==="/jobs") {
    if(!session) return json({error:"Login required"},401);
    const b=await readBody(request);
    if(!b.title) return json({error:"Job title is required"},400);
    const r={job_id:uid("job"),organisation_id:String(b.organisation_id||""),title:String(b.title).slice(0,200),location:String(b.location||""),employment_type:String(b.employment_type||""),description:String(b.description||""),salary_range:String(b.salary_range||""),status:"pending",posted_at:now(),created_at:now()};
    await appendRow(env,"Jobs",r); await audit(env,session.member_id,"job.submit","job",r.job_id);
    return json({ok:true,job_id:r.job_id},201);
  }
  if (method==="POST" && path.startsWith("/jobs/") && path.endsWith("/apply")) {
    if(!session) return json({error:"Login required"},401);
    const id=path.split("/")[2], jobs=await getRows(env,"Jobs");
    if(!jobs.some(j=>j.job_id===id && j.status==="approved")) return json({error:"Job not found"},404);
    const apps=await getRows(env,"Applications");
    if(apps.some(a=>a.job_id===id&&a.member_id===session.member_id)) return json({error:"Already applied"},409);
    const b=await readBody(request), r={application_id:uid("app"),job_id:id,member_id:session.member_id,cover_note:String(b.cover_note||""),status:"submitted",applied_at:now()};
    await appendRow(env,"Applications",r); await audit(env,session.member_id,"job.apply","application",r.application_id);
    return json({ok:true,application_id:r.application_id},201);
  }
  if (method==="GET" && path==="/events") {
    const items=(await getRows(env,"Events")).filter(x=>x.status==="approved").slice(0,100);
    return json({items});
  }
  if (method==="POST" && path==="/events") {
    if(!session) return json({error:"Login required"},401);
    const b=await readBody(request);
    if(!b.title) return json({error:"Event title is required"},400);
    const r={event_id:uid("evt"),organisation_id:String(b.organisation_id||""),title:String(b.title).slice(0,200),event_type:String(b.event_type||""),venue:String(b.venue||""),location:String(b.location||""),event_date:String(b.event_date||""),description:String(b.description||""),registration_url:String(b.registration_url||""),status:"pending",created_at:now()};
    await appendRow(env,"Events",r); await audit(env,session.member_id,"event.submit","event",r.event_id);
    return json({ok:true,event_id:r.event_id},201);
  }
  if (path.startsWith("/admin/")) {
    if(!requireAdmin(session)) return json({error:"Administrator access required"},403);
    if(method==="GET" && path==="/admin/dashboard") {
      const names=Object.keys(TABLES), counts={};
      for(const n of names) counts[n]=(await getRows(env,n)).length;
      return json({counts});
    }
    if(method==="GET" && path==="/admin/pending") {
      const [organisations,jobs,events]=await Promise.all([getRows(env,"Organisations"),getRows(env,"Jobs"),getRows(env,"Events")]);
      return json({organisations:organisations.filter(x=>x.status==="pending"),jobs:jobs.filter(x=>x.status==="pending"),events:events.filter(x=>x.status==="pending")});
    }
    if(method==="POST" && path==="/admin/approve") {
      const b=await readBody(request), map={organisation:["Organisations","organisation_id"],job:["Jobs","job_id"],event:["Events","event_id"]};
      const target=map[b.type]; if(!target) return json({error:"Invalid record type"},400);
      const rows=await getRows(env,target[0]), row=rows.find(x=>x[target[1]]===b.id);
      if(!row) return json({error:"Record not found"},404);
      row.status=b.approve?"approved":"rejected";
      await replaceRow(env,target[0],target[1],b.id,row);
      await audit(env,session.member_id,`admin.${row.status}`,b.type,b.id);
      return json({ok:true,status:row.status});
    }
  }
  return json({error:"Not found"},404);
}

export default {
  async fetch(request,env) {
    try {
      const origin=request.headers.get("origin");
      if(origin && origin!==env.APP_ORIGIN) return json({error:"Origin not allowed"},403);
      const response=await route(request,env);
      return withCors(response,env);
    } catch (err) {
      console.error(err);
      return withCors(json({error:"Internal server error",detail:env.ENVIRONMENT==="development"?String(err.message):undefined},500),env);
    }
  }
};
