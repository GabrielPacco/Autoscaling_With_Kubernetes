<script setup lang="ts">
import { ref } from "vue";
import { login, register } from "../api";
import { useStore } from "../store";
import { useRouter } from "vue-router";

const router = useRouter();
const { saveToken } = useStore();

const email = ref("a@a.com");
const password = ref("123456");
const error = ref<string | null>(null);
const success = ref<string | null>(null);
const loading = ref(false);

async function doLogin() {
  error.value = null; success.value = null; loading.value = true;
  try {
    const res = await login(email.value, password.value);
    saveToken(res.access_token);
    success.value = "¡Login correcto! Redirigiendo…";
    setTimeout(()=>router.push("/media"), 300);
  } catch (e: any) {
    error.value = parseErr(e);
  } finally { loading.value = false; }
}
async function doRegister() {
  error.value = null; success.value = null; loading.value = true;
  try {
    await register(email.value, password.value);
    await doLogin();
  } catch (e:any) {
    error.value = parseErr(e);
  } finally { loading.value = false; }
}

function parseErr(e:any){
  try {
    const msg = e?.message ?? String(e);
    if (msg.includes("Failed to fetch")) return "No se pudo conectar al backend. Revisa VITE_API_BASE y CORS.";
    return msg;
  } catch { return "Error inesperado"; }
}
</script>

<template>
  <section class="wrap">
    <h1>Login</h1>

    <label>Email</label>
    <input v-model="email" type="email" placeholder="tu@correo.com" />

    <label>Password</label>
    <input v-model="password" type="password" placeholder="••••••••" />

    <div class="actions">
      <button class="btn accent" :disabled="loading" @click="doLogin">Login</button>
      <button class="btn" :disabled="loading" @click="doRegister">Register</button>
    </div>

    <p v-if="success" class="ok">{{ success }}</p>
    <p v-if="error" class="err">{{ error }}</p>
  </section>
</template>

<style scoped>
.wrap{
  width:min(520px, 100%); margin: 40px auto; padding: 22px 22px 26px;
  border-radius:16px; background:white; border:1px solid #e5e7eb;
  box-shadow: 0 10px 30px rgba(0,0,0,.08);
  font-family: system-ui, -apple-system, Segoe UI, Roboto, "Helvetica Neue";
}
h1{ margin:0 0 16px; color:#0f172a; }
label{ display:block; margin:12px 0 6px; color:#475569; font-weight:600; }
input{
  width:100%; padding:10px 12px; border-radius:10px; border:1px solid #cbd5e1; outline:none;
}
input:focus{ border-color:#6366f1; box-shadow: 0 0 0 3px rgba(99,102,241,.18); }

.actions{ display:flex; gap:10px; margin-top:14px; }
.btn{
  padding:10px 16px; border-radius:999px; border:1px solid #e5e7eb; background:#fff; cursor:pointer;
}
.btn:hover{ transform: translateY(-1px); box-shadow: 0 8px 16px rgba(0,0,0,.08); }
.btn.accent{ background:#6366f1; color:white; border-color:#6366f1; }
.btn.accent:hover{ box-shadow: 0 10px 24px rgba(99,102,241,.35); }

.err{ color:#b91c1c; margin-top:10px; }
.ok{ color:#15803d; margin-top:10px; }
</style>
