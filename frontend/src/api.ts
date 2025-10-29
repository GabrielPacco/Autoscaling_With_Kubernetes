const API = (import.meta.env.VITE_API_BASE ?? "/api").replace(/\/$/, "");

function getToken(){ return localStorage.getItem("token"); }
function authHeaders(init: Record<string,string> = {}) {
  const h = new Headers(init); const t = getToken(); if (t) h.set("Authorization", `Bearer ${t}`); return h;
}
function apiUrl(path:string, qs?:Record<string,any>){
  const isAbs = /^https?:\/\//i.test(API);
  const base = isAbs ? API : "";
  const url = new URL(`${base}${path}`, window.location.origin);
  if (qs) for (const [k,v] of Object.entries(qs)) if (v!==undefined && v!==null && v!=="") url.searchParams.set(k,String(v));
  return isAbs ? url.toString() : `${API}${url.pathname}${url.search}`;
}

/* Auth */
export async function register(email:string,password:string){
  const r=await fetch(apiUrl("/auth/register"),{method:"POST",headers:authHeaders({"Content-Type":"application/json"}),body:JSON.stringify({email,password})});
  if(!r.ok) throw new Error(await r.text()); return r.json();
}
export async function login(email:string,password:string){
  const r=await fetch(apiUrl("/auth/login"),{method:"POST",headers:authHeaders({"Content-Type":"application/json"}),body:JSON.stringify({email,password})});
  if(!r.ok) throw new Error(await r.text()); return r.json();
}

/* Media */
export async function listMediaPaged(q="",page=1,size=10){
  const r=await fetch(apiUrl("/media",{q,page,size}),{headers:authHeaders()});
  if(!r.ok) throw new Error(await r.text()); return r.json(); // {items, page, size, total}
}
export async function createMedia(data:{filename:string; size?:number; mime?:string; storage_path?:string;}){
  const r=await fetch(apiUrl("/media"),{method:"POST",headers:authHeaders({"Content-Type":"application/json"}),body:JSON.stringify(data)});
  if(!r.ok) throw new Error(await r.text()); return r.json();
}

/* Jobs */
export async function listJobs(){
  const r=await fetch(apiUrl("/jobs"),{headers:authHeaders()});
  if(!r.ok) throw new Error(await r.text()); return r.json();
}
export async function createJob(media_id:number,type="transcode",params:any={}){
  const r=await fetch(apiUrl("/jobs"),{method:"POST",headers:authHeaders({"Content-Type":"application/json"}),body:JSON.stringify({media_id,type,params})});
  if(!r.ok) throw new Error(await r.text()); return r.json();
}
export function setToken(t:string){ localStorage.setItem("token",t); }
